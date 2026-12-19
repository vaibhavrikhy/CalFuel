package dev.fuellog.coreapi.skin;

import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Repository;

import dev.fuellog.coreapi.db.UserDb;

@Repository
public class SkinNoteRepository {

	private static final String COLUMNS = "id, log_date, noted_at, severity, severity_score, text, tags";

	public record DayMax(LocalDate date, int maxScore) {
	}

	private final UserDb db;

	public SkinNoteRepository(UserDb db) {
		this.db = db;
	}

	public List<SkinNote> onDay(UUID userId, LocalDate day) {
		return db.run(userId, jdbc -> jdbc.sql("select " + COLUMNS
				+ " from skin_notes where user_id = :uid and log_date = :day order by noted_at")
			.param("uid", userId)
			.param("day", day)
			.query(SkinNoteRepository::map)
			.list());
	}

	public List<SkinNote> between(UUID userId, LocalDate from, LocalDate to) {
		return db.run(userId, jdbc -> jdbc.sql("select " + COLUMNS
				+ " from skin_notes where user_id = :uid and log_date between :from and :to order by noted_at")
			.param("uid", userId)
			.param("from", from)
			.param("to", to)
			.query(SkinNoteRepository::map)
			.list());
	}

	public List<DayMax> maxScoresBetween(UUID userId, LocalDate from, LocalDate to) {
		return db.run(userId, jdbc -> jdbc.sql("""
				select log_date, max(coalesce(severity_score,
					case severity when 0 then 0 when 1 then 1 when 2 then 3 when 3 then 5 end)) as max_score
				from skin_notes
				where user_id = :uid and log_date between :from and :to
					and (severity_score is not null or severity is not null)
				group by log_date
				""")
			.param("uid", userId)
			.param("from", from)
			.param("to", to)
			.query((rs, n) -> new DayMax(rs.getObject("log_date", LocalDate.class), rs.getInt("max_score")))
			.list());
	}

	public SkinNote insert(UUID userId, SkinNoteInput in) {
		return db.run(userId, jdbc -> jdbc.sql("""
				insert into skin_notes (user_id, log_date, noted_at, severity, severity_score, text, tags)
				values (:uid, :day, :at, :severity, :score, :text, string_to_array(:tags, chr(31)))
				""" + " returning " + COLUMNS)
			.param("uid", userId)
			.param("day", in.date())
			.param("at", in.notedAt())
			.param("severity", in.severityOrFromScore())
			.param("score", in.scoreOrFromSeverity())
			.param("text", in.text() == null ? "" : in.text().strip())
			.param("tags", String.join("\u001f", in.tags() == null ? List.of() : in.tags().stream().map(String::strip).toList()))
			.query(SkinNoteRepository::map)
			.single());
	}

	public boolean delete(UUID userId, UUID noteId) {
		return db.run(userId, jdbc -> jdbc.sql("delete from skin_notes where id = :id and user_id = :uid")
			.param("id", noteId)
			.param("uid", userId)
			.update()) > 0;
	}

	private static SkinNote map(ResultSet rs, int n) throws SQLException {
		Array tags = rs.getArray("tags");
		return new SkinNote(rs.getObject("id", UUID.class), rs.getObject("log_date", LocalDate.class),
				rs.getObject("noted_at", OffsetDateTime.class), (Integer) rs.getObject("severity", Integer.class),
				(Integer) rs.getObject("severity_score", Integer.class), rs.getString("text"),
				tags == null ? List.of() : List.of((String[]) tags.getArray()));
	}

}
