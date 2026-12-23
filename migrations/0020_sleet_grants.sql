-- Grant lookup is by the invited email on every studio request.
create index if not exists workspace_grants_email_live
  on workspace_grants (lower(email), created_at)
  where revoked_at is null;
