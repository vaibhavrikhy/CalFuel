package dev.fuellog.coreapi.meals;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.stereotype.Repository;

import dev.fuellog.coreapi.db.UserDb;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

@Repository
public class MealRepository {

	public record DayTotals(LocalDate date, double kcal, double protein, Double sugar, double alcoholStd, double drinkingKcal) {
	}

	public record Frequent(String rawText, String label, int count) {
	}

	private static final String COLUMNS = """
			id, log_date, eaten_at, label, raw_text, items::text as items, kcal, protein_g, carbs_g, fat_g, sugar_g,
			alcohol_std, assumptions, note, photo_path""";

	private final UserDb db;
	private final JsonMapper json;

	public MealRepository(UserDb db, JsonMapper json) {
		this.db = db;
		this.json = json;
	}

	public List<Meal> onDay(UUID userId, LocalDate day) {
		return db.run(userId, jdbc -> jdbc.sql("select " + COLUMNS + """

				from meals where user_id = :uid and log_date = :day order by eaten_at
				""")
			.param("uid", userId)
			.param("day", day)
			.query(this::map)
			.list());
	}

	public List<DayTotals> totalsBetween(UUID userId, LocalDate from, LocalDate to) {
		return db.run(userId, jdbc -> jdbc.sql("""
				select log_date, sum(kcal) as kcal, sum(protein_g) as protein, sum(sugar_g) as sugar, sum(alcohol_std) as alcohol,
				       coalesce(sum(kcal) filter (where alcohol_std > 0), 0) as drinking_kcal
				from meals where user_id = :uid and log_date between :from and :to
				group by log_date order by log_date
				""")
			.param("uid", userId)
			.param("from", from)
			.param("to", to)
			.query((rs, n) -> new DayTotals(rs.getObject("log_date", LocalDate.class), rs.getDouble("kcal"),
					rs.getDouble("protein"), nullableDouble(rs, "sugar"), rs.getDouble("alcohol"), rs.getDouble("drinking_kcal")))
			.list());
	}

	public List<Meal> between(UUID userId, LocalDate from, LocalDate to) {
		return db.run(userId, jdbc -> jdbc.sql("select " + COLUMNS + """

				from meals where user_id = :uid and log_date between :from and :to order by eaten_at
				""")
			.param("uid", userId)
			.param("from", from)
			.param("to", to)
			.query(this::map)
			.list());
	}

	public List<Frequent> frequent(UUID userId, int limit) {
		return db.run(userId, jdbc -> jdbc.sql("""
				select min(raw_text) as raw_text,
				       (array_agg(label order by eaten_at desc))[1] as label,
				       count(*) as n
				from meals
				where user_id = :uid and length(trim(raw_text)) between 1 and 90
				group by lower(trim(raw_text))
				order by n desc, max(eaten_at) desc
				limit :limit
				""")
			.param("uid", userId)
			.param("limit", limit)
			.query((rs, n) -> new Frequent(rs.getString("raw_text").strip(), rs.getString("label"), rs.getInt("n")))
			.list());
	}

	public Meal insert(UUID userId, MealInput in) {
		return insert(userId, in, "manual");
	}

	public Meal insert(UUID userId, MealInput in, String model) {
		return db.run(userId, jdbc -> jdbc.sql("""
				insert into meals (user_id, log_date, eaten_at, label, raw_text, items, kcal, protein_g, carbs_g, fat_g,
				                   sugar_g, alcohol_std, assumptions, note, model)
				values (:uid, :day, :at, :label, :raw, cast(:items as jsonb), :kcal, :p, :c, :f, :sugar, :alc, :assumptions, :note, :model)
				""" + " returning " + COLUMNS)
			.param("uid", userId)
			.param("day", in.date())
			.param("at", in.eatenAt())
			.param("label", in.label().strip())
			.param("raw", orEmpty(in.rawText()))
			.param("items", json.writeValueAsString(in.items() == null ? List.of() : in.items()))
			.param("kcal", in.kcal())
			.param("p", in.protein())
			.param("c", in.carbs())
			.param("f", in.fat())
			.param("sugar", in.sugar(), java.sql.Types.NUMERIC)
			.param("alc", in.alcoholStd() == null ? 0.0 : in.alcoholStd())
			.param("assumptions", orEmpty(in.assumptions()))
			.param("note", orEmpty(in.note()))
			.param("model", model)
			.query(this::map)
			.single());
	}

	public Optional<Meal> update(UUID userId, UUID mealId, MealEdit in) {
		return db.run(userId, jdbc -> jdbc.sql("""
				update meals set eaten_at = :at, label = :label, kcal = :kcal, protein_g = :p, carbs_g = :c, fat_g = :f,
				                 sugar_g = :sugar, alcohol_std = :alc
				where id = :id and user_id = :uid
				""" + " returning " + COLUMNS)
			.param("id", mealId)
			.param("uid", userId)
			.param("at", in.eatenAt())
			.param("label", in.label().strip())
			.param("kcal", in.kcal())
			.param("p", in.protein())
			.param("c", in.carbs())
			.param("f", in.fat())
			.param("sugar", in.sugar(), java.sql.Types.NUMERIC)
			.param("alc", in.alcoholStd() == null ? 0.0 : in.alcoholStd())
			.query(this::map)
			.optional());
	}

	public boolean delete(UUID userId, UUID mealId) {
		return db.run(userId, jdbc -> jdbc.sql("delete from meals where id = :id and user_id = :uid")
			.param("id", mealId)
			.param("uid", userId)
			.update()) > 0;
	}

	private Meal map(ResultSet rs, int n) throws SQLException {
		List<MealItem> items = json.readValue(rs.getString("items"), new TypeReference<List<MealItem>>() {
		});
		return new Meal(rs.getObject("id", UUID.class), rs.getObject("log_date", LocalDate.class),
				rs.getObject("eaten_at", OffsetDateTime.class), rs.getString("label"), rs.getString("raw_text"), items,
				rs.getDouble("kcal"), rs.getDouble("protein_g"), rs.getDouble("carbs_g"), rs.getDouble("fat_g"),
				nullableDouble(rs, "sugar_g"),
				rs.getDouble("alcohol_std"), rs.getString("assumptions"), rs.getString("note"), rs.getString("photo_path"));
	}

	private static Double nullableDouble(ResultSet rs, String column) throws SQLException {
		double v = rs.getDouble(column);
		return rs.wasNull() ? null : v;
	}

	private static String orEmpty(String s) {
		return s == null ? "" : s.strip();
	}

}
