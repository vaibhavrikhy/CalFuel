package dev.fuellog.coreapi.profile;

import java.util.Optional;
import java.util.UUID;

import org.springframework.stereotype.Repository;

import dev.fuellog.coreapi.db.UserDb;
import dev.fuellog.coreapi.web.BadRequestException;

@Repository
public class ProfileRepository {

	private final UserDb db;

	public ProfileRepository(UserDb db) {
		this.db = db;
	}

	public Optional<Profile> find(UUID userId) {
		return db.run(userId, jdbc -> jdbc.sql("""
				select age, sex, height_in, weight_lb, activity, goal, health_notes, display_name,
				       custom_kcal, custom_protein, custom_carbs, custom_fat, drinks_alcohol, tracks_skin
				from profiles where user_id = :uid
				""")
			.param("uid", userId)
			.query((rs, n) -> new Profile(rs.getInt("age"), rs.getString("sex"), rs.getInt("height_in"),
					rs.getDouble("weight_lb"), rs.getDouble("activity"), rs.getString("goal"), rs.getString("health_notes"),
					rs.getString("display_name"), rs.getObject("custom_kcal", Integer.class),
					rs.getObject("custom_protein", Integer.class), rs.getObject("custom_carbs", Integer.class),
					rs.getObject("custom_fat", Integer.class),
					rs.getObject("drinks_alcohol", Boolean.class), rs.getObject("tracks_skin", Boolean.class)))
			.optional());
	}

	public Profile require(UUID userId) {
		return find(userId).orElseThrow(() -> new BadRequestException("Finish setting up your profile first."));
	}

	public void save(UUID userId, Profile p) {
		db.run(userId, jdbc -> jdbc.sql("""
				insert into profiles (user_id, age, sex, height_in, weight_lb, activity, goal, health_notes, display_name,
				  custom_kcal, custom_protein, custom_carbs, custom_fat, drinks_alcohol, tracks_skin, updated_at)
				values (:uid, :age, :sex, :height, :weight, :activity, :goal, :notes, :name, :ck, :cp, :cc, :cf, :drinks, :skin, now())
				on conflict (user_id) do update set
				  age = excluded.age, sex = excluded.sex, height_in = excluded.height_in,
				  weight_lb = excluded.weight_lb, activity = excluded.activity, goal = excluded.goal,
				  health_notes = excluded.health_notes, display_name = excluded.display_name,
				  custom_kcal = excluded.custom_kcal, custom_protein = excluded.custom_protein,
				  custom_carbs = excluded.custom_carbs, custom_fat = excluded.custom_fat,
				  drinks_alcohol = excluded.drinks_alcohol, tracks_skin = excluded.tracks_skin, updated_at = now()
				""")
			.param("uid", userId)
			.param("age", p.age())
			.param("sex", p.sex())
			.param("height", p.heightIn())
			.param("weight", p.weightLb())
			.param("activity", p.activity())
			.param("goal", p.goal())
			.param("notes", p.healthNotes())
			.param("name", p.displayName())
			.param("ck", p.customKcal(), java.sql.Types.INTEGER)
			.param("cp", p.customProtein(), java.sql.Types.INTEGER)
			.param("cc", p.customCarbs(), java.sql.Types.INTEGER)
			.param("cf", p.customFat(), java.sql.Types.INTEGER)
			.param("drinks", p.drinksAlcohol(), java.sql.Types.BOOLEAN)
			.param("skin", p.tracksSkin(), java.sql.Types.BOOLEAN)
			.update());
	}

}
