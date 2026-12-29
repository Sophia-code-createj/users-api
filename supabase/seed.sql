-- Optional fictional demonstration records. Run after the migration as project owner.
INSERT INTO public.users (first_name,last_name,email,bio,major,graduation_year) VALUES
('Maya','Chen','maya.chen@example.com','Free Thursday after class. Walk with me?','Environmental Science',2028),
('Jordan','Brooks','jordan.brooks@example.com','Tuesday study buddy? Breaks encouraged.','Computer Science',2027),
('Sofia','Reyes','sofia.reyes@example.com','Movie Thursday? Help me pick one.','Radio/Television/Film',2029),
('Eli','Patel','eli.patel@example.com','Learning Catan. Other beginners welcome.','Economics',2028)
ON CONFLICT(email) DO NOTHING;
INSERT INTO public.user_profiles(id,bio)
SELECT id,bio FROM public.users ON CONFLICT(id) DO NOTHING;
