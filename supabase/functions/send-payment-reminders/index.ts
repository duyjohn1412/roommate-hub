// Supabase Edge Function: send-payment-reminders (scheduled via pg_cron)
// Updates overdue chore statuses and reminds ONLY unpaid expense participants
// while respecting each room's reminder cap and cooldown settings.

import { createClient } from 'npm:@supabase/supabase-js@^2.49.0';

Deno.serve(async (req) => {
  const cronSecret = Deno.env.get('REMINDER_CRON_SECRET');
  const providedSecret = req.headers.get('x-cron-secret');
  if (cronSecret && providedSecret !== cronSecret) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();

  let choresMarkedOverdue = 0;
  let remindersSent = 0;

  // 1. Mark overdue chore assignments
  const { data: overdueChores } = await supabase
    .from('chore_assignments')
    .select('id, room_id, assignee_id, chore_id')
    .in('status', ['assigned', 'in_progress'])
    .lt('due_at', nowIso);

  if (overdueChores && overdueChores.length > 0) {
    const ids = overdueChores.map((c) => c.id);
    await supabase
      .from('chore_assignments')
      .update({ status: 'overdue', updated_at: nowIso })
      .in('id', ids);
    choresMarkedOverdue = ids.length;
  }

  // 2. Find overdue expenses and send reminders ONLY to unpaid participants
  const { data: overdueExpenses } = await supabase
    .from('expenses')
    .select('id, room_id, title, currency_code, due_at')
    .lte('due_at', nowIso);

  if (overdueExpenses && overdueExpenses.length > 0) {
    for (const expense of overdueExpenses) {
      const { data: settings } = await supabase
        .from('room_settings')
        .select('reminder_cooldown_hours, max_reminders_per_participant')
        .eq('room_id', expense.room_id)
        .maybeSingle();

      const cooldownHours = settings?.reminder_cooldown_hours ?? 24;
      const maxReminders = settings?.max_reminders_per_participant ?? 3;
      const cooldownMs = cooldownHours * 60 * 60 * 1000;

      const { data: unpaidParticipants } = await supabase
        .from('expense_participants')
        .select('id, user_id, share_minor')
        .eq('expense_id', expense.id)
        .eq('payment_status', 'unpaid');

      if (!unpaidParticipants || unpaidParticipants.length === 0) continue;

      const { data: existingNotifs } = await supabase
        .from('notifications')
        .select('recipient_id, created_at, payload')
        .eq('room_id', expense.room_id)
        .eq('type', 'payment_overdue');

      for (const participant of unpaidParticipants) {
        const prior = (existingNotifs ?? []).filter(
          (n) =>
            n.recipient_id === participant.user_id &&
            n.payload?.expenseId === expense.id,
        );

        if (prior.length >= maxReminders) continue;
        const sentRecently = prior.some(
          (n) => nowMs - Date.parse(n.created_at) < cooldownMs,
        );
        if (sentRecently) continue;

        const { error: insertErr } = await supabase.from('notifications').insert({
          room_id: expense.room_id,
          recipient_id: participant.user_id,
          type: 'payment_overdue',
          title: 'Payment overdue',
          body: `Your share for "${expense.title}" (${expense.currency_code}) is overdue. Please transfer and mark it as paid.`,
          payload: {
            expenseId: expense.id,
            currencyCode: expense.currency_code,
            shareMinor: participant.share_minor,
          },
        });

        if (!insertErr) {
          remindersSent += 1;
        }
      }
    }
  }

  return new Response(
    JSON.stringify({
      ok: true,
      checkedAt: nowIso,
      choresMarkedOverdue,
      remindersSent,
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
});
