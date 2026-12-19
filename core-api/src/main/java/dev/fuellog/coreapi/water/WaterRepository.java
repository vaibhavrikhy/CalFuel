package dev.fuellog.coreapi.water;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Repository;

import dev.fuellog.coreapi.db.UserDb;

@Repository
public class WaterRepository {

	private static final String COLUMNS = "id, log_date, logged_at, ml";
	private static final String SETTINGS = "target_ml, unit, remind, remind_from, remind_to, remind_every_min, time_zone";

	private final UserDb db;

	public WaterRepository(UserDb db) {
		this.db = db;
	}

	public List<WaterEntry> onDay(UUID userId, LocalDate day) {
		return db.run(userId, jdbc -> jdbc.sql("select " + COLUMNS
				+ " from water_logs where user_id = :uid and log_date = :day order by logged_at")
			.param("uid", userId)
			.param("day", day)
			.query(WaterRepository::map)
			.list());
	}

	public WaterEntry insert(UUID userId, WaterInput in) {
		return db.run(userId, jdbc -> jdbc.sql("""
				insert into water_logs (user_id, log_date, logged_at, ml) values (:uid, :day, :at, :ml)
				""" + " returning " + COLUMNS)
			.param("uid", userId)
			.param("day", in.date())
			.param("at", in.loggedAt())
			.param("ml", in.ml())
			.query(WaterRepository::map)
			.single());
	}

	public boolean delete(UUID userId, UUID id) {
		return db.run(userId, jdbc -> jdbc.sql("delete from water_logs where id = :id and user_id = :uid")
			.param("id", id)
			.param("uid", userId)
			.update()) > 0;
	}

	public WaterSettings settings(UUID userId) {
		return db.run(userId, jdbc -> jdbc.sql("select " + SETTINGS + " from water_settings where user_id = :uid")
			.param("uid", userId)
			.query(WaterRepository::mapSettings)
			.optional())
			.orElse(WaterSettings.DEFAULT);
	}

	public WaterSettings saveSettings(UUID userId, WaterSettings s) {
		return db.run(userId, jdbc -> jdbc.sql("""
				insert into water_settings (user_id, target_ml, unit, remind, remind_from, remind_to, remind_every_min, time_zone)
				values (:uid, :target, :unit, :remind, :from, :to, :every, :tz)
				on conflict (user_id) do update set target_ml = excluded.target_ml, unit = excluded.unit,
				    remind = excluded.remind, remind_from = excluded.remind_from, remind_to = excluded.remind_to,
				    remind_every_min = excluded.remind_every_min, time_zone = excluded.time_zone, updated_at = now()
				""" + " returning " + SETTINGS)
			.param("uid", userId)
			.param("target", s.targetMl(), java.sql.Types.INTEGER)
			.param("unit", s.unit())
			.param("remind", s.remind())
			.param("from", s.remindFrom())
			.param("to", s.remindTo())
			.param("every", s.remindEveryMin())
			.param("tz", s.timeZone())
			.query(WaterRepository::mapSettings)
			.single());
	}

	private static WaterEntry map(ResultSet rs, int n) throws SQLException {
		return new WaterEntry(rs.getObject("id", UUID.class), rs.getObject("log_date", LocalDate.class),
				rs.getObject("logged_at", OffsetDateTime.class), rs.getDouble("ml"));
	}

	private static WaterSettings mapSettings(ResultSet rs, int n) throws SQLException {
		int target = rs.getInt("target_ml");
		return new WaterSettings(rs.wasNull() ? null : target, rs.getString("unit"), rs.getBoolean("remind"),
				rs.getInt("remind_from"), rs.getInt("remind_to"), rs.getInt("remind_every_min"), rs.getString("time_zone"));
	}

}
