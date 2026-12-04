-- Realtime publication for mobile and web interaction updates.

do $$
begin
  begin
    alter publication supabase_realtime add table public.app_notifications;
  exception
    when duplicate_object or undefined_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.ride_requests;
  exception
    when duplicate_object or undefined_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.rides;
  exception
    when duplicate_object or undefined_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.ratings;
  exception
    when duplicate_object or undefined_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.point_ledger;
  exception
    when duplicate_object or undefined_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.user_badges;
  exception
    when duplicate_object or undefined_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.green_impact_records;
  exception
    when duplicate_object or undefined_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.announcements;
  exception
    when duplicate_object or undefined_object then null;
  end;
end
$$;
