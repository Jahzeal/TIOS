import { useState, useEffect, useCallback } from 'react';
import { Zap, Play, Pause, Save, Users, Square, Clock, CheckCircle, Mail, Phone, MessageSquare, Smartphone } from 'lucide-react';
import { API, T, StatusBadge, inputStyle } from './shared.jsx';

const CHANNEL_OPTIONS = [
  { value: 'EMAIL', label: 'Email', Icon: Mail, color: '#818cf8' },
  { value: 'CALL', label: 'AI Voice Call', Icon: Phone, color: '#34d399' },
  { value: 'SMS', label: 'SMS Text', Icon: Smartphone, color: '#fbbf24' },
  { value: 'WHATSAPP', label: 'WhatsApp', Icon: MessageSquare, color: '#22c55e' },
];

export default function AutopilotPanel({ token, leads, onNotify }) {
  const [sequence, setSequence] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [enrolling, setEnrolling] = useState(false);

  const loadSequence = useCallback(async () => {
    try {
      const res = await API('/api/sequences', token);
      if (res.ok) {
        const data = await res.json();
        setSequence(data);
      }
    } catch {
      onNotify?.('❌ Failed to load 10-step sequence');
    } finally {
      setLoading(false);
    }
  }, [token, onNotify]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    API('/api/sequences', token)
      .then(async (res) => {
        if (!active) return;
        if (res.ok) {
          const data = await res.json();
          if (active) setSequence(data);
        }
      })
      .catch(() => {
        if (active) onNotify?.('❌ Failed to load 10-step sequence');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, onNotify]);

  const updateStep = (index, field, value) => {
    setSequence(prev => {
      if (!prev) return prev;
      const nextSteps = [...(prev.steps || [])];
      nextSteps[index] = { ...nextSteps[index], [field]: value };
      return { ...prev, steps: nextSteps };
    });
  };

  const saveSequence = async (overrides = {}) => {
    if (!sequence) return;
    setSaving(true);
    const payload = { ...sequence, ...overrides };
    try {
      const res = await API(`/api/sequences/${sequence.id}`, token, {
        method: 'PUT',
        body: JSON.stringify({
          name: payload.name,
          isActive: payload.isActive,
          steps: payload.steps,
          autoSearchEnabled: payload.autoSearchEnabled,
          autoSearchQuery: payload.autoSearchQuery,
          autoSearchLocation: payload.autoSearchLocation,
          autoSearchKeywords: payload.autoSearchKeywords,
        }),
      });
      if (res.ok) {
        const updated = await res.json();
        setSequence(prev => ({ ...prev, ...updated }));
        onNotify?.('✅ 10-Step Autopilot saved!');
      } else {
        onNotify?.('❌ Failed to save Autopilot settings');
      }
    } catch {
      onNotify?.('❌ Network error saving Autopilot');
    }
    setSaving(false);
  };

  const enrollAllUnenrolled = async () => {
    if (!sequence || !leads?.length) return;
    const alreadyEnrolledIds = new Set((sequence.enrollments || []).map(e => e.leadId));
    const targetIds = leads.filter(l => !alreadyEnrolledIds.has(l.id)).map(l => l.id);

    if (targetIds.length === 0) {
      onNotify?.('⚠️ All current leads are already enrolled');
      return;
    }

    setEnrolling(true);
    try {
      const res = await API('/api/sequences/enroll', token, {
        method: 'POST',
        body: JSON.stringify({ leadIds: targetIds, sequenceId: sequence.id }),
      });
      if (res.ok) {
        const data = await res.json();
        onNotify?.(`✅ Enrolled ${data.enrolledCount} leads into 10-step cadence`);
        await loadSequence();
      } else {
        onNotify?.('❌ Failed to enroll leads');
      }
    } catch {
      onNotify?.('❌ Network error enrolling leads');
    }
    setEnrolling(false);
  };

  const stopEnrollment = async (enrollmentId) => {
    try {
      const res = await API(`/api/sequences/enrollments/${enrollmentId}/stop`, token, {
        method: 'POST',
      });
      if (res.ok) {
        onNotify?.('⏹️ Lead follow-up stopped');
        await loadSequence();
      }
    } catch {
      onNotify?.('❌ Network error stopping enrollment');
    }
  };

  if (loading || !sequence) {
    return (
      <div style={T.card}>
        <div style={{ color: 'rgba(248,250,252,0.5)', fontSize: '0.9rem', padding: '2rem', textAlign: 'center' }}>
          Loading 10-Step Omnichannel Autopilot…
        </div>
      </div>
    );
  }

  const steps = Array.isArray(sequence.steps) ? sequence.steps : [];
  const enrollments = Array.isArray(sequence.enrollments) ? sequence.enrollments : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Top Control Bar */}
      <div style={T.card}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
          <div>
            <div style={{ ...T.sectionTitle, marginBottom: '0.35rem' }}>
              <Zap size={17} color="#818cf8" />
              {sequence.name || '10-Step Omnichannel Autopilot'}
            </div>
            <p style={{ margin: 0, fontSize: '0.8rem', color: 'rgba(248,250,252,0.5)' }}>
              Follows up up to 10 times across Email, AI Voice Call, SMS, and WhatsApp — and stops automatically when a lead replies, books, or pays.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <button
              onClick={() => {
                const next = !sequence.isActive;
                setSequence(prev => ({ ...prev, isActive: next }));
                saveSequence({ isActive: next });
              }}
              style={{
                ...T.btn,
                background: sequence.isActive ? 'rgba(16,185,129,0.15)' : 'rgba(245,158,11,0.15)',
                color: sequence.isActive ? '#34d399' : '#fbbf24',
                border: `1px solid ${sequence.isActive ? 'rgba(16,185,129,0.35)' : 'rgba(245,158,11,0.35)'}`,
                display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
              }}
            >
              {sequence.isActive ? <><Pause size={14} />Autopilot Active</> : <><Play size={14} />Autopilot Paused</>}
            </button>
            <button
              onClick={enrollAllUnenrolled}
              disabled={enrolling}
              style={{ ...T.btn, ...T.btnPrimary, display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <Users size={14} />
              {enrolling ? 'Enrolling…' : 'Enroll All Leads'}
            </button>
            <button
              onClick={() => saveSequence()}
              disabled={saving}
              style={{ ...T.btn, ...T.btnSuccess, display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <Save size={14} />
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </div>
      </div>

      {/* Daily Auto-Find Scheduler */}
      <div style={T.card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.9rem' }}>
          <div style={{ ...T.sectionTitle, marginBottom: 0 }}>
            <Clock size={16} color="#34d399" />
            Daily Autonomous Lead Discovery (&quot;While Your Team Sleeps&quot;)
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', color: '#f8fafc', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={Boolean(sequence.autoSearchEnabled)}
              onChange={e => setSequence(prev => ({ ...prev, autoSearchEnabled: e.target.checked }))}
            />
            Run daily automatically
          </label>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.85rem' }}>
          <div>
            <label style={T.label}>Industry / Query</label>
            <input
              style={inputStyle(false)}
              value={sequence.autoSearchQuery || ''}
              onChange={e => setSequence(prev => ({ ...prev, autoSearchQuery: e.target.value }))}
              placeholder="e.g. Roofing Contractors"
            />
          </div>
          <div>
            <label style={T.label}>Location</label>
            <input
              style={inputStyle(false)}
              value={sequence.autoSearchLocation || ''}
              onChange={e => setSequence(prev => ({ ...prev, autoSearchLocation: e.target.value }))}
              placeholder="e.g. Austin, TX"
            />
          </div>
          <div>
            <label style={T.label}>Decision-Maker Titles</label>
            <input
              style={inputStyle(false)}
              value={sequence.autoSearchKeywords || ''}
              onChange={e => setSequence(prev => ({ ...prev, autoSearchKeywords: e.target.value }))}
              placeholder="e.g. Founder, CEO, Owner"
            />
          </div>
        </div>
      </div>

      {/* 10-Step Cadence Builder */}
      <div style={T.card}>
        <div style={T.sectionTitle}>
          <CheckCircle size={16} color="#818cf8" />
          10-Step Follow-Up Sequence
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {steps.map((step, idx) => (
            <div
              key={idx}
              style={{
                padding: '0.9rem',
                borderRadius: 12,
                background: 'rgba(255,255,255,0.025)',
                border: '1px solid rgba(255,255,255,0.07)',
                display: 'grid',
                gridTemplateColumns: '75px 155px 115px 1fr',
                gap: '0.75rem',
                alignItems: 'start',
              }}
            >
              <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#a5b4fc', paddingTop: '0.45rem' }}>
                Step {idx + 1}
              </div>

              <div>
                <label style={{ ...T.label, fontSize: '0.66rem' }}>Channel</label>
                <select
                  value={step.channel}
                  onChange={e => updateStep(idx, 'channel', e.target.value)}
                  style={{ ...inputStyle(false), padding: '0.45rem 0.55rem', fontSize: '0.8rem', background: '#0f111a' }}
                >
                  {CHANNEL_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ ...T.label, fontSize: '0.66rem' }}>Wait (Hours)</label>
                <input
                  type="number"
                  min={0}
                  value={step.delayHours ?? 0}
                  onChange={e => updateStep(idx, 'delayHours', Number(e.target.value))}
                  style={{ ...inputStyle(false), padding: '0.45rem 0.55rem', fontSize: '0.8rem' }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                {step.channel === 'EMAIL' && (
                  <input
                    value={step.subject || ''}
                    onChange={e => updateStep(idx, 'subject', e.target.value)}
                    placeholder="Email subject..."
                    style={{ ...inputStyle(false), padding: '0.4rem 0.6rem', fontSize: '0.78rem' }}
                  />
                )}
                <textarea
                  value={step.template || ''}
                  onChange={e => updateStep(idx, 'template', e.target.value)}
                  placeholder="Message / call script template (supports {{name}} and {{company}})"
                  style={{ ...inputStyle(false), minHeight: 54, resize: 'vertical', padding: '0.45rem 0.6rem', fontSize: '0.78rem' }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Live Enrollments */}
      <div style={T.card}>
        <div style={T.sectionTitle}>
          <Users size={16} color="#818cf8" />
          Active &amp; Completed Lead Enrollments ({enrollments.length})
        </div>
        {enrollments.length === 0 ? (
          <div style={{ color: 'rgba(248,250,252,0.45)', fontSize: '0.85rem', padding: '1rem 0' }}>
            No leads enrolled yet. Import or discover leads, or click &quot;Enroll All Leads&quot; above.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={T.th}>Lead / Company</th>
                  <th style={T.th}>Progress</th>
                  <th style={T.th}>Last Channel</th>
                  <th style={T.th}>Status</th>
                  <th style={T.th}>Stop Reason</th>
                  <th style={T.th}>Action</th>
                </tr>
              </thead>
              <tbody>
                {enrollments.map(enr => (
                  <tr key={enr.id}>
                    <td style={T.td}>
                      <div style={{ fontWeight: 600, color: '#f8fafc' }}>
                        {enr.lead?.companyName || enr.lead?.name || 'Lead'}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'rgba(248,250,252,0.45)' }}>
                        {enr.lead?.email || enr.lead?.phone || '—'}
                      </div>
                    </td>
                    <td style={T.td}>Step {enr.currentStep} / {steps.length || 10}</td>
                    <td style={T.td}>{enr.lastChannel || '—'}</td>
                    <td style={T.td}><StatusBadge status={enr.status} /></td>
                    <td style={T.td}>{enr.stopReason || '—'}</td>
                    <td style={T.td}>
                      {enr.status === 'ACTIVE' && (
                        <button
                          onClick={() => stopEnrollment(enr.id)}
                          style={{ ...T.btn, ...T.btnDanger, padding: '4px 10px', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        >
                          <Square size={12} />Stop
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
