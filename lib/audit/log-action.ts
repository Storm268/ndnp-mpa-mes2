// NDNP MPA-MES — Shared Audit Logging
// Inserts immutable records into public.audit_log.
// Any authenticated user can INSERT; only system_admin can SELECT.
// Records are protected by DB-level immutability rules (no UPDATE / DELETE).

import { createClient } from '@/lib/supabase/client'

// Map of human-readable action labels used in the UI
export const ACTION_LABELS: Record<string, string> = {
  create:              'Record Created',
  update:              'Record Updated',
  delete:              'Record Deleted',
  login:               'User Login',
  logout:              'User Logout',
  failed_login:        'Failed Login',
  password_change:     'Password Changed',
  permission_change:   'Role Changed',
  user_created:        'User Created',
  validation_decision: 'Park Incident Validation',
  // Extended actions (stored as create/update + table_name)
  form_submit:         'Form Submission',
  alert_acknowledged:  'Alert Acknowledged',
  alert_resolved:      'Alert Resolved',
  report_downloaded:   'Report Downloaded',
  data_export:         'Data Exported',
}

export const TABLE_LABELS: Record<string, string> = {
  coral_surveys:            'Benthic Survey (FR-FORM-01)',
  fish_surveys:             'Fish Survey (FR-FORM-02)',
  heritage_assessments:     'Heritage Assessment (FR-FORM-03)',
  patrol_logs:              'Patrol Log (FR-FORM-04)',
  water_quality:            'Water Quality (FR-FORM-05)',
  visitor_surveys:          'Visitor Survey (FR-FORM-06)',
  citizen_science_reports:  'Park Incidents & Wildlife (FR-FORM-07/08)',
  seagrass_surveys:         'Seagrass Survey (FR-FORM-09)',
  alerts:                   'Alerts',
  notification_routing:     'Notification Routing',
  reports:                  'Reports',
  profiles:                 'User Profiles',
  audit_log:                'Audit Log',
}

export type AuditActionType =
  | 'create' | 'update' | 'delete'
  | 'login'  | 'logout' | 'failed_login'
  | 'password_change' | 'permission_change'
  | 'user_created' | 'validation_decision'

export interface LogActionOptions {
  /** One of the audit_action enum values */
  action: AuditActionType
  /** The DB table this action relates to (e.g. 'coral_surveys', 'alerts', 'reports') */
  tableName?: string
  /** ID of the affected record */
  recordId?: string
  /** Human-readable description stored in after_value */
  description?: string
  /** Extra metadata stored in after_value */
  metadata?: Record<string, unknown>
}

/**
 * Log a user action to the immutable audit_log table.
 * Fire-and-forget — errors are caught silently so they never block UX.
 */
export async function logAction(opts: LogActionOptions): Promise<void> {
  try {
    const userAgent =
      typeof window !== 'undefined' ? navigator.userAgent.slice(0, 200) : null

    if (typeof window !== 'undefined') {
      const res = await fetch('/api/audit/log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({
          action: opts.action,
          tableName: opts.tableName ?? null,
          recordId: opts.recordId ?? null,
          description: opts.description ?? null,
          metadata: opts.metadata ?? {},
          userAgent,
        }),
      })
      if (res.ok) return
    }

    const sb = createClient()
    const { data: { user } } = await sb.auth.getUser()
    if (!user) return

    const { data: profile } = await sb
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    await sb.from('audit_log').insert({
      user_id:     user.id,
      user_email:  user.email ?? null,
      user_role:   profile?.role ?? null,
      action_type: opts.action,
      table_name:  opts.tableName ?? null,
      record_id:   opts.recordId || null,
      after_value: {
        description: opts.description ?? null,
        ...opts.metadata,
      },
      user_agent: userAgent,
    })
  } catch {
    // Audit failures are silent — never block the user action
  }
}

/**
 * Convenience wrappers for common audit events
 */
export const audit = {
  formSubmit: (tableName: string, recordId: string, label: string) =>
    logAction({ action: 'create', tableName, recordId, description: `Form submitted: ${label}`, metadata: { event_type: 'form_submit', form_label: label } }),

  alertAcknowledged: (alertId: string, alertTitle: string) =>
    logAction({ action: 'update', tableName: 'alerts', recordId: alertId, description: `Alert acknowledged: ${alertTitle}`, metadata: { event_type: 'alert_acknowledged' } }),

  alertResolved: (alertId: string, alertTitle: string) =>
    logAction({ action: 'update', tableName: 'alerts', recordId: alertId, description: `Alert resolved: ${alertTitle}`, metadata: { event_type: 'alert_resolved', status: 'resolved' } }),

  reportDownloaded: (reportType: string, dateRange: { start: string; end: string }) =>
    logAction({ action: 'create', tableName: 'reports', description: `PDF downloaded: ${reportType}`, metadata: { event_type: 'report_downloaded', report_type: reportType, period_start: dateRange.start, period_end: dateRange.end } }),

  dataExported: (tableName: string, description: string, metadata?: Record<string, unknown>) =>
    logAction({ action: 'create', tableName, description, metadata: { event_type: 'data_export', ...metadata } }),

  csValidation: (reportId: string, decision: 'approved' | 'rejected', notes?: string) =>
    logAction({ action: 'validation_decision', tableName: 'citizen_science_reports', recordId: reportId, description: `Park Incident ${decision}`, metadata: { decision, notes } }),

  login: (method?: string) =>
    logAction({ action: 'login', tableName: 'profiles', description: `User logged in${method ? ` via ${method}` : ''}` }),

  logout: () =>
    logAction({ action: 'logout', tableName: 'profiles', description: 'User logged out' }),

  roleChange: (targetUserId: string, oldRole: string, newRole: string) =>
    logAction({ action: 'permission_change', tableName: 'profiles', recordId: targetUserId, description: `Role changed: ${oldRole} → ${newRole}`, metadata: { old_role: oldRole, new_role: newRole } }),
}

