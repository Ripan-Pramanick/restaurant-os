import { formatINR, toPaise, type UUID } from '@restaurant-os/types';
import { getServerSupabaseAndContext, resolveActiveBranchId } from '@/lib/server-context';
import { StaffOperationsClient } from './StaffOperationsClient';

export default async function StaffManagementPage() {
  const { supabase, ctx } = await getServerSupabaseAndContext();
  const branchId = await resolveActiveBranchId(supabase, ctx);
  const todayIso = new Date().toISOString().slice(0, 10);

  const [
    { data: staffRows },
    { data: todayAttendance },
    { data: upcomingShifts },
    { data: salaryRows },
    { data: waiterOrders },
    { data: cashierInvoices },
  ] = await Promise.all([
    supabase
      .from('staff_profiles')
      .select(
        `
        id,
        employee_code,
        designation,
        monthly_salary_paise,
        memberships!inner(
          user_id,
          profiles!inner(full_name, email)
        )
      `
      )
      .eq('tenant_id', ctx.tenantId)
      .eq('is_active', true),
    supabase
      .from('attendance')
      .select('staff_profile_id, clock_in_at, clock_out_at, status')
      .eq('tenant_id', ctx.tenantId)
      .eq('branch_id', branchId)
      .eq('attendance_date', todayIso),
    supabase
      .from('shifts')
      .select('id, shift_date, start_time, end_time, staff_profiles!inner(employee_code, designation)')
      .eq('tenant_id', ctx.tenantId)
      .eq('branch_id', branchId)
      .gte('shift_date', todayIso)
      .order('shift_date', { ascending: true })
      .limit(20),
    supabase
      .from('salary_records')
      .select('id, salary_month, days_present, net_payable_paise, status, staff_profiles!inner(employee_code, designation)')
      .eq('tenant_id', ctx.tenantId)
      .eq('branch_id', branchId)
      .order('salary_month', { ascending: false })
      .limit(20),
    supabase
      .from('orders')
      .select('placed_by_user_id, total_paise, profiles(full_name)')
      .eq('tenant_id', ctx.tenantId)
      .eq('branch_id', branchId)
      .neq('status', 'cancelled')
      .not('placed_by_user_id', 'is', null),
    supabase
      .from('invoices')
      .select('cashier_user_id, amount_paid_paise, profiles(full_name)')
      .eq('tenant_id', ctx.tenantId)
      .eq('branch_id', branchId)
      .not('cashier_user_id', 'is', null),
  ]);

  const attMap = new Map<string, { clockIn: string; clockOut: string | null }>();
  for (const a of todayAttendance ?? []) {
    attMap.set(a.staff_profile_id as string, {
      clockIn: a.clock_in_at as string,
      clockOut: (a.clock_out_at as string | null) ?? null,
    });
  }

  // Aggregate waiter-wise orders & cashier-wise sales
  const waiterAgg = new Map<string, { name: string; count: number; totalPaise: number }>();
  for (const o of waiterOrders ?? []) {
    const uid = o.placed_by_user_id as string;
    const prof = o.profiles as unknown as { full_name: string } | null;
    const curr = waiterAgg.get(uid) ?? {
      name: prof?.full_name ?? 'Steward',
      count: 0,
      totalPaise: 0,
    };
    curr.count += 1;
    curr.totalPaise += Number(o.total_paise ?? 0);
    waiterAgg.set(uid, curr);
  }

  const cashierAgg = new Map<string, { name: string; invoices: number; collectedPaise: number }>();
  for (const inv of cashierInvoices ?? []) {
    const uid = inv.cashier_user_id as string;
    const prof = inv.profiles as unknown as { full_name: string } | null;
    const curr = cashierAgg.get(uid) ?? {
      name: prof?.full_name ?? 'Cashier',
      invoices: 0,
      collectedPaise: 0,
    };
    curr.invoices += 1;
    curr.collectedPaise += Number(inv.amount_paid_paise ?? 0);
    cashierAgg.set(uid, curr);
  }

  const staffList = (staffRows ?? []).map((row) => {
    const mem = row.memberships as unknown as {
      profiles: { full_name: string; email: string };
    };
    const att = attMap.get(row.id as string);
    return {
      id: row.id as UUID,
      employeeCode: row.employee_code as string,
      designation: row.designation as string,
      fullName: mem.profiles.full_name,
      monthlySalaryFormatted: formatINR(toPaise(Number(row.monthly_salary_paise ?? 0))),
      clockInAt: att?.clockIn ?? null,
      clockOutAt: att?.clockOut ?? null,
    };
  });

  return (
    <StaffOperationsClient
      todayIso={todayIso}
      staffList={staffList}
      shifts={(upcomingShifts ?? []).map((s) => {
        const sp = s.staff_profiles as unknown as { employee_code: string; designation: string };
        return {
          id: s.id as UUID,
          shiftDate: s.shift_date as string,
          startTime: s.start_time as string,
          endTime: s.end_time as string,
          employeeCode: sp.employee_code,
          designation: sp.designation,
        };
      })}
      salaries={(salaryRows ?? []).map((sr) => {
        const sp = sr.staff_profiles as unknown as { employee_code: string; designation: string };
        return {
          id: sr.id as UUID,
          salaryMonth: sr.salary_month as string,
          daysPresent: Number(sr.days_present),
          netPayableFormatted: formatINR(toPaise(Number(sr.net_payable_paise ?? 0))),
          status: sr.status as string,
          employeeCode: sp.employee_code,
          designation: sp.designation,
        };
      })}
      waiterReport={Array.from(waiterAgg.values())}
      cashierReport={Array.from(cashierAgg.values())}
    />
  );
}