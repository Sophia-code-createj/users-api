import { pool } from "../src/config/postgres.js";

// Fictional examples, inserted into our own database, never the workshop API.
const users = [
  [
    "Maya",
    "Chen",
    "maya.chen@example.com",
    "Free Thursday after class. Walk with me?",
    "Environmental Science",
    2028,
  ],
  [
    "Jordan",
    "Brooks",
    "jordan.brooks@example.com",
    "Tuesday study buddy? Breaks encouraged.",
    "Computer Science",
    2027,
  ],
  [
    "Sofia",
    "Reyes",
    "sofia.reyes@example.com",
    "Movie Thursday? Help me pick one.",
    "Radio/Television/Film",
    2029,
  ],
  [
    "Eli",
    "Patel",
    "eli.patel@example.com",
    "Learning Catan. Other beginners welcome.",
    "Economics",
    2028,
  ],
];
try {
  for (const user of users) {
    await pool.query(
      "INSERT INTO users (first_name, last_name, email, bio, major, graduation_year) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (email) DO NOTHING",
      user,
    );
  }
  console.log("Seed examples are ready. Existing profiles were preserved.");
} finally {
  await pool.end();
}
