CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  first_name VARCHAR(80) NOT NULL CHECK (length(trim(first_name)) > 0),
  last_name VARCHAR(80) NOT NULL CHECK (length(trim(last_name)) > 0),
  email VARCHAR(254) NOT NULL UNIQUE CHECK (email = lower(email)),
  bio VARCHAR(500) NOT NULL DEFAULT '',
  major VARCHAR(120) NOT NULL DEFAULT '',
  graduation_year INTEGER CHECK (graduation_year BETWEEN 1900 AND 2100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
