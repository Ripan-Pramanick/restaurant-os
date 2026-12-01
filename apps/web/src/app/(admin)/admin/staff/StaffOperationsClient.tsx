'use client';

import * as React from 'react';
import { Banknote, CalendarClock, LogIn, LogOut, Trophy } from 'lucide-react';
import { formatINR, toPaise, type UUID } from '@restaurant-os/types';
import { Button, StatusBadge, SurfaceCard } from '@restaurant-os/ui';
import {
  clockAttendanceAction,
  generateSalaryAction,
  scheduleShiftAction,
} from './actions';

export function StaffOperationsClient({
  todayIso,
  staffList,
  shifts,
  salaries,
  waiterReport,
  cashierReport,
}: {
  todayIso: string;
  staffList: Array<{
    id: UUID;
    employeeCode: string;
    designation: string;
    fullName: string;
    monthlySalaryFormatted: string;
    clockInAt: string | null;
    clockOutAt: string | null;
  }>;
  shifts: Array<{
    id: UUID;
    shiftDate: string;
    startTime: string;
    endTime: string;
    employeeCode: string;
    designation: string;
  }>;
  salaries: Array<{
    id: UUID;
    salaryMonth: string;
    daysPresent: number;
    netPayableFormatted: string;
    status: string;
    employeeCode: string;
    designation: string;
  }>;
  waiterReport: Array<{ name: string; count: number; totalPaise: number }>;
  cashierReport: Array<{ name: string; invoices: number; collectedPaise: number }>;
}) {
  const [shiftStaffId, setShiftStaffId] = React.useState<UUID>(staffList[0]?.id ?? '');
  const [shiftDate, setShiftDate] = React.useState(todayIso);
  const [startTime, setStartTime] = React.useState('11:00');
  const [endTime, setEndTime] = React.useState('21:00');

  const [payStaffId, setPayStaffId] = React.useState<UUID>(staffList[0]?.id ?? '');
  const [salaryMonth, setSalaryMonth] = React.useState(`${todayIso.slice(0, 7)}-01`);
  const [daysPresent, setDaysPresent] = React.useState('26');
  const [bonusRupees, setBonusRupees] = React.useState('0');

  const [busy, setBusy] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  async function handleScheduleShift(e: React.FormEvent) {
    e.preventDefault();
    if (!shiftStaffId) return;
    setBusy(true);
    setErrorMsg(null);
    const res = await scheduleShiftAction({
      staffProfileId: shiftStaffId,
      shiftDate,
      startTime,
      endTime,
    });
    setBusy(false);
    if (!res.ok) setErrorMsg(res.error ?? 'Failed to schedule shift');
  }

  async function handleGenerateSalary(e: React.FormEvent) {
    e.preventDefault();
    if (!payStaffId) return;
    setBusy(true);
    setErrorMsg(null);
    const res = await generateSalaryAction({
      staffProfileId: payStaffId,
      salaryMonth,
      daysPresent: Number(daysPresent),
      bonusRupees: Number(bonusRupees) || 0,
      deductionsRupees: 0,
    });
    setBusy(false);
    if (!res.ok) setErrorMsg(res.error ?? 'Failed to generate salary record');
  }

  return (
    <div className="space-y-8">
      <div>
        <StatusBadge tone="gold">Workforce & Performance Analytics</StatusBadge>
        <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight">
          Staff Attendance, Shift Scheduling & Payroll
        </h2>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-[#B83A3A] bg-[#B83A3A]/15 px-4 py-3 text-xs text-[#E86B6B]">
          {errorMsg}
        </div>
      )}

      {/* Live Daily Attendance Board */}
      <SurfaceCard surface="obsidian" className="space-y-4">
        <h3 className="font-display text-base font-semibold text-gold">
          Live Shift Attendance ({todayIso})
        </h3>
        <div className="divide-y divide-obsidian-border text-xs">
          {staffList.map((staff) => (
            <div key={staff.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-semibold text-white">
                  {staff.fullName}{' '}
                  <span className="font-mono text-gold">({staff.employeeCode})</span>
                </p>
                <p className="text-stone-light">
                  {staff.designation} • Base: {staff.monthlySalaryFormatted}/mo
                </p>
              </div>
              <div className="flex items-center gap-2">
                {staff.clockInAt ? (
                  <StatusBadge tone="emerald">
                    In: {staff.clockInAt.slice(11, 16)}
                    {staff.clockOutAt ? ` • Out: ${staff.clockOutAt.slice(11, 16)}` : ''}
                  </StatusBadge>
                ) : (
                  <StatusBadge tone="stone">Not Clocked In</StatusBadge>
                )}

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => clockAttendanceAction(staff.id, 'clock_in')}
                >
                  <LogIn className="h-3.5 w-3.5 text-[#49B684]" />
                  <span>Clock In</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => clockAttendanceAction(staff.id, 'clock_out')}
                >
                  <LogOut className="h-3.5 w-3.5 text-gold" />
                  <span>Clock Out</span>
                </Button>
              </div>
            </div>
          ))}
        </div>
      </SurfaceCard>

      {/* Shift Scheduler & Monthly Salary Generator */}
      <div className="grid gap-6 lg:grid-cols-2">
        <SurfaceCard surface="obsidian" className="space-y-4">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-gold" />
            <h3 className="font-display text-base font-semibold">Schedule Staff Shift</h3>
          </div>
          <form onSubmit={handleScheduleShift} className="grid gap-3 text-xs sm:grid-cols-2">
            <select
              value={shiftStaffId}
              onChange={(e) => setShiftStaffId(e.target.value as UUID)}
              className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-white sm:col-span-2"
            >
              {staffList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.designation})
                </option>
              ))}
            </select>
            <input
              type="date"
              value={shiftDate}
              onChange={(e) => setShiftDate(e.target.value)}
              className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
              />
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
              />
            </div>
            <Button type="submit" variant="gold" isLoading={busy} className="sm:col-span-2">
              Assign Shift
            </Button>
          </form>

          {shifts.length > 0 && (
            <div className="divide-y divide-obsidian-border border-t border-obsidian-border pt-2 text-xs">
              {shifts.map((sh) => (
                <div key={sh.id} className="flex justify-between py-2">
                  <span className="font-mono text-white">
                    {sh.shiftDate} • {sh.employeeCode}
                  </span>
                  <span className="text-gold">
                    {sh.startTime} – {sh.endTime}
                  </span>
                </div>
              ))}
            </div>
          )}
        </SurfaceCard>

        <SurfaceCard surface="obsidian" className="space-y-4">
          <div className="flex items-center gap-2">
            <Banknote className="h-4 w-4 text-gold" />
            <h3 className="font-display text-base font-semibold">Generate Monthly Salary Record</h3>
          </div>
          <form onSubmit={handleGenerateSalary} className="grid gap-3 text-xs sm:grid-cols-2">
            <select
              value={payStaffId}
              onChange={(e) => setPayStaffId(e.target.value as UUID)}
              className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-white sm:col-span-2"
            >
              {staffList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.monthlySalaryFormatted})
                </option>
              ))}
            </select>
            <input
              type="text"
              value={salaryMonth}
              onChange={(e) => setSalaryMonth(e.target.value)}
              placeholder="YYYY-MM-01"
              className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
            />
            <input
              type="number"
              min="0"
              max="31"
              value={daysPresent}
              onChange={(e) => setDaysPresent(e.target.value)}
              placeholder="Days Present (out of 26)"
              className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-white"
            />
            <input
              type="number"
              min="0"
              value={bonusRupees}
              onChange={(e) => setBonusRupees(e.target.value)}
              placeholder="Performance Bonus (INR)"
              className="h-10 rounded-xl border border-obsidian-border bg-obsidian px-3 text-white sm:col-span-2"
            />
            <Button type="submit" variant="gold" isLoading={busy} className="sm:col-span-2">
              Compute & Approve Payroll Record
            </Button>
          </form>

          {salaries.length > 0 && (
            <div className="divide-y divide-obsidian-border border-t border-obsidian-border pt-2 text-xs">
              {salaries.map((sr) => (
                <div key={sr.id} className="flex items-center justify-between py-2">
                  <span>
                    {sr.salaryMonth} • {sr.employeeCode} ({sr.daysPresent}d)
                  </span>
                  <span className="font-semibold text-gold">{sr.netPayableFormatted}</span>
                </div>
              ))}
            </div>
          )}
        </SurfaceCard>
      </div>

      {/* Waiter-wise & Cashier-wise Reports */}
      <div className="grid gap-6 lg:grid-cols-2">
        <SurfaceCard surface="obsidian" className="space-y-3">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-gold" />
            <h3 className="font-display text-base font-semibold">Waiter-Wise Order Performance</h3>
          </div>
          <div className="divide-y divide-obsidian-border text-xs">
            {waiterReport.map((w, idx) => (
              <div key={idx} className="flex justify-between py-2.5">
                <span className="text-white">{w.name}</span>
                <span className="text-gold">
                  {w.count} Orders • {formatINR(toPaise(w.totalPaise))}
                </span>
              </div>
            ))}
          </div>
        </SurfaceCard>

        <SurfaceCard surface="obsidian" className="space-y-3">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-gold" />
            <h3 className="font-display text-base font-semibold">Cashier-Wise Collection Report</h3>
          </div>
          <div className="divide-y divide-obsidian-border text-xs">
            {cashierReport.map((c, idx) => (
              <div key={idx} className="flex justify-between py-2.5">
                <span className="text-white">{c.name}</span>
                <span className="text-gold">
                  {c.invoices} Bills • {formatINR(toPaise(c.collectedPaise))}
                </span>
              </div>
            ))}
          </div>
        </SurfaceCard>
      </div>
    </div>
  );
}