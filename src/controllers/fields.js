export const DIRECTORY_FIELDS =
  "id,auth_user_id,first_name,last_name,major,graduation_year,created_at,user_profiles(id,bio,interests,contact_email)";
export const POST_FIELDS =
  "id,author_id,body,created_at,author:users(id,first_name,last_name)";
