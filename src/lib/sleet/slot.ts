type Query = (text: string, params: unknown[]) => Promise<Record<string, unknown>[]>;

/** One success slot. False when the cap is already full. A null cap always claims. */
export async function claimSuccessSlot(query: Query, codeId: string, userId: string): Promise<boolean> {
  const rows = await query(
    `update qr_codes
       set success_count = success_count + 1, updated_at = now()
     where id = $1 and user_id = $2
       and (scan_limit is null or success_count < scan_limit)
     returning id`,
    [codeId, userId],
  );
  return rows.length > 0;
}
