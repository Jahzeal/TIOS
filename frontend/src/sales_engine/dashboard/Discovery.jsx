import { useState, useEffect } from 'react';
import { Search, Clock, Loader, Trash2, FolderOpen, Square, Upload, FileSpreadsheet } from 'lucide-react';
import { API, T, StatusBadge, inputStyle } from './shared.jsx';

const LEAD_FIELDS = [
  { key: 'name', label: 'Contact Name' },
  { key: 'companyName', label: 'Company' },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone' },
  { key: 'website', label: 'Website' },
  { key: 'notes', label: 'Notes' },
];

function parseCsvRows(rawText) {
  const lines = rawText
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return { headers: [], rows: [] };

  const delimiter = lines[0].includes('\t') && !lines[0].includes(',') ? '\t' : ',';
  const splitLine = (line) => {
    const result = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  };

  const headers = splitLine(lines[0]);
  const rows = lines.slice(1).map(splitLine);
  return { headers, rows };
}

function guessColumnMapping(headers) {
  const mapping = {};
  headers.forEach((h, idx) => {
    const norm = h.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (mapping.email === undefined && norm.includes('email')) mapping.email = idx;
    else if (mapping.phone === undefined && (norm.includes('phone') || norm.includes('mobile') || norm.includes('tel') || norm.includes('whatsapp'))) mapping.phone = idx;
    else if (mapping.companyName === undefined && (norm.includes('company') || norm.includes('business') || norm.includes('org'))) mapping.companyName = idx;
    else if (mapping.name === undefined && (norm.includes('name') || norm.includes('contact') || norm.includes('person'))) mapping.name = idx;
    else if (mapping.website === undefined && (norm.includes('web') || norm.includes('url') || norm.includes('domain') || norm.includes('site'))) mapping.website = idx;
    else if (mapping.notes === undefined && (norm.includes('note') || norm.includes('comment') || norm.includes('desc'))) mapping.notes = idx;
  });
  return mapping;
}

export default function Discovery({ token, jobs, onRefresh, onNotify, onViewJobLeads, settings }) {
  const [discMode, setDiscMode] = useState('search');
  const [query,    setQuery]    = useState('');
  const [location, setLocation] = useState('');
  const [keywords, setKeywords] = useState('');
  const [urls,     setUrls]     = useState('');
  const [loading,  setLoading]  = useState(false);
  const [focused,  setFocused]  = useState(null);

  // Import state
  const [campaignName, setCampaignName] = useState('');
  const [csvText, setCsvText] = useState('');
  const [parsedCsv, setParsedCsv] = useState({ headers: [], rows: [] });
  const [colMap, setColMap] = useState({});
  const [autoFollowUp, setAutoFollowUp] = useState(true);

  useEffect(() => {
    if (settings) {
      setQuery(prev => prev || settings.crawlIndustry || '');
      setLocation(prev => prev || settings.crawlLocation || '');
      setKeywords(prev => prev || settings.crawlKeywords || '');
    }
  }, [settings]);

  const tabStyle = (active) => ({
    padding: '0.5rem 1.1rem', borderRadius: 8,
    border: active ? '1px solid rgba(99,102,241,0.4)' : '1px solid transparent',
    cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.82rem', fontWeight: 600,
    transition: 'all 0.18s',
    background: active ? 'rgba(99,102,241,0.2)' : 'transparent',
    color:      active ? '#a5b4fc'              : 'rgba(248,250,252,0.4)',
  });

  const startJob = async () => {
    if (discMode === 'search' && (!query || !location)) { onNotify('⚠️ Enter query and location'); return; }
    if (discMode === 'urls'   && !urls.trim())           { onNotify('⚠️ Enter at least one URL');  return; }
    setLoading(true);
    try {
      const endpoint = discMode === 'search' ? '/api/jobs/search' : '/api/jobs/urls';
      const body     = discMode === 'search'
        ? { query, location, keywords }
        : { urls: urls.split('\n').filter(Boolean) };
      const res = await API(endpoint, token, { method: 'POST', body: JSON.stringify(body) });
      if (res.ok) {
        onNotify('✅ Job started!');
        setQuery(''); setLocation(''); setKeywords(''); setUrls('');
        onRefresh();
      } else {
        const e = await res.json();
        onNotify(`❌ ${e.message}`);
      }
    } catch { onNotify('❌ Network error'); }
    setLoading(false);
  };

  const handleCsvInput = (text) => {
    setCsvText(text);
    const parsed = parseCsvRows(text);
    setParsedCsv(parsed);
    if (parsed.headers.length > 0) {
      setColMap(guessColumnMapping(parsed.headers));
    } else {
      setColMap({});
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!campaignName) {
      setCampaignName(file.name.replace(/\.[^/.]+$/, ''));
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      handleCsvInput(String(ev.target?.result || ''));
    };
    reader.readAsText(file);
  };

  const importLeads = async () => {
    if (parsedCsv.rows.length === 0) {
      onNotify('⚠️ Upload a CSV file or paste lead rows first');
      return;
    }
    if (colMap.email === undefined && colMap.phone === undefined) {
      onNotify('⚠️ Map at least an Email or Phone column');
      return;
    }

    const mappedLeads = parsedCsv.rows.map((row) => ({
      name: colMap.name !== undefined ? row[colMap.name] : undefined,
      companyName: colMap.companyName !== undefined ? row[colMap.companyName] : undefined,
      email: colMap.email !== undefined ? row[colMap.email] : undefined,
      phone: colMap.phone !== undefined ? row[colMap.phone] : undefined,
      website: colMap.website !== undefined ? row[colMap.website] : undefined,
      notes: colMap.notes !== undefined ? row[colMap.notes] : undefined,
    }));

    setLoading(true);
    try {
      const res = await API('/api/jobs/import', token, {
        method: 'POST',
        body: JSON.stringify({
          campaignName: campaignName || undefined,
          autoFollowUp,
          leads: mappedLeads,
        }),
      });
      const data = await res.json();
      if (res.ok && data.importedCount > 0) {
        onNotify(`✅ Imported ${data.importedCount} leads${data.skippedCount ? ` (${data.skippedCount} skipped)` : ''}`);
        setCsvText('');
        setParsedCsv({ headers: [], rows: [] });
        setColMap({});
        setCampaignName('');
        onRefresh();
      } else {
        onNotify(`⚠️ ${data.message || 'No valid leads imported'}`);
      }
    } catch {
      onNotify('❌ Network error importing leads');
    }
    setLoading(false);
  };

  const deleteJob = async (id) => {
    await API(`/api/jobs/${id}`, token, { method: 'DELETE' });
    onRefresh();
  };

  const stopJob = async (id) => {
    try {
      const res = await API(`/api/jobs/${id}/stop`, token, { method: 'POST' });
      if (res.ok) {
        onNotify('⏹️ Job stopping...');
        onRefresh();
      } else {
        const e = await res.json();
        onNotify(`❌ ${e.message}`);
      }
    } catch {
      onNotify('❌ Network error stopping job');
    }
  };

  return (
    <div style={T.card}>
      <div style={T.sectionTitle}><Search size={16} />Lead Discovery</div>
      <p style={{ fontSize: '0.8rem', color: 'rgba(248, 250, 252, 0.45)', lineHeight: '1.4', marginTop: '-0.5rem', marginBottom: '1.25rem' }}>
        Launch automated B2B web scraping jobs. Enter custom keywords/titles to target specific roles manually, or leave it to inherit your default settings configuration.
      </p>

      {/* Mode tabs — Lead Source Picker */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '1.25rem' }}>
        <button style={tabStyle(discMode === 'search')} onClick={() => setDiscMode('search')}>Auto-Find Leads (Search)</button>
        <button style={tabStyle(discMode === 'urls')}   onClick={() => setDiscMode('urls')}>Direct URL List</button>
        <button style={tabStyle(discMode === 'import')} onClick={() => setDiscMode('import')}>Import Your Own Data (CSV)</button>
      </div>

      {discMode === 'search' ? (
        <div style={{ 
          padding: '2.5rem 1.5rem', background: 'rgba(99, 102, 241, 0.02)', 
          border: '1px dashed rgba(99, 102, 241, 0.2)', borderRadius: '12px',
          textAlign: 'center', marginBottom: '1.25rem'
        }}>
          <Search size={32} style={{ color: '#818cf8', marginBottom: '0.75rem', opacity: 0.7 }} />
          <h4 style={{ margin: '0 0 0.4rem 0', color: '#f8fafc', fontSize: '0.9rem', fontWeight: 700 }}>Custom Search Filters Active</h4>
          <p style={{ margin: 0, fontSize: '0.78rem', color: 'rgba(248, 250, 252, 0.45)', lineHeight: 1.5 }}>
            Configure your target niche, location, role titles, and company filters inside the left sidebar. <br/>
            Click <strong>"Search"</strong> at the bottom of the filters list to trigger the discovery campaign.
          </p>
        </div>
      ) : discMode === 'urls' ? (
        <>
          <div style={{ marginBottom: '1rem' }}>
            <label style={T.label}>URLs (one per line)</label>
            <textarea
              style={{ ...inputStyle(focused === 'urls'), minHeight: 120, resize: 'vertical' }}
              value={urls}
              onChange={e => setUrls(e.target.value)}
              onFocus={() => setFocused('urls')}
              onBlur={() => setFocused(null)}
              placeholder={'https://example.com\nhttps://another.com'}
            />
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem' }}>
            <button
              onClick={startJob}
              disabled={loading}
              style={{ ...T.btn, ...T.btnPrimary, display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}
            >
              {loading ? <><Loader size={15} />Starting…</> : <><Search size={15} />Start Scrape</>}
            </button>
          </div>
        </>
      ) : (
        <div style={{ marginBottom: '1.5rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
            <div>
              <label style={T.label}>Campaign Name (Optional)</label>
              <input
                style={inputStyle(focused === 'campaign')}
                value={campaignName}
                onChange={e => setCampaignName(e.target.value)}
                onFocus={() => setFocused('campaign')}
                onBlur={() => setFocused(null)}
                placeholder="e.g. Q1 Inbound Prospects"
              />
            </div>
            <div>
              <label style={T.label}>Upload CSV File</label>
              <label style={{
                ...inputStyle(false),
                display: 'flex', alignItems: 'center', gap: '0.5rem',
                cursor: 'pointer', color: '#a5b4fc', borderStyle: 'dashed',
              }}>
                <Upload size={15} />
                <span>Choose .csv file…</span>
                <input type="file" accept=".csv,.txt" onChange={handleFileUpload} style={{ display: 'none' }} />
              </label>
            </div>
          </div>

          <div style={{ marginBottom: '1rem' }}>
            <label style={T.label}>Or Paste CSV / Spreadsheet Rows (with header row)</label>
            <textarea
              style={{ ...inputStyle(focused === 'csv'), minHeight: 110, resize: 'vertical', fontFamily: 'monospace', fontSize: '0.78rem' }}
              value={csvText}
              onChange={e => handleCsvInput(e.target.value)}
              onFocus={() => setFocused('csv')}
              onBlur={() => setFocused(null)}
              placeholder={'Name,Company,Email,Phone,Website,Notes\nJane Doe,Acme Corp,jane@acme.com,+15551234567,acme.com,Interested in demo'}
            />
          </div>

          {parsedCsv.headers.length > 0 && (
            <div style={{ padding: '1rem', borderRadius: 12, background: 'rgba(99,102,241,0.06)', border: '1px solid rgba(99,102,241,0.2)', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', fontWeight: 700, color: '#f8fafc', marginBottom: '0.75rem' }}>
                <FileSpreadsheet size={15} color="#818cf8" />
                Map Columns ({parsedCsv.rows.length} rows detected)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.65rem', marginBottom: '1rem' }}>
                {LEAD_FIELDS.map(field => (
                  <div key={field.key}>
                    <label style={{ ...T.label, fontSize: '0.68rem' }}>{field.label}</label>
                    <select
                      value={colMap[field.key] ?? ''}
                      onChange={e => setColMap(prev => ({
                        ...prev,
                        [field.key]: e.target.value === '' ? undefined : Number(e.target.value),
                      }))}
                      style={{ ...inputStyle(false), padding: '0.45rem 0.6rem', fontSize: '0.78rem', background: '#0f111a' }}
                    >
                      <option value="">-- Skip --</option>
                      {parsedCsv.headers.map((h, idx) => (
                        <option key={idx} value={idx}>{h || `Column ${idx + 1}`}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              {parsedCsv.rows.length > 0 && (
                <div style={{ overflowX: 'auto', marginBottom: '0.75rem' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                    <thead>
                      <tr>
                        <th style={T.th}>Name</th>
                        <th style={T.th}>Company</th>
                        <th style={T.th}>Email</th>
                        <th style={T.th}>Phone</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parsedCsv.rows.slice(0, 5).map((r, i) => (
                        <tr key={i}>
                          <td style={T.td}>{colMap.name !== undefined ? r[colMap.name] || '—' : '—'}</td>
                          <td style={T.td}>{colMap.companyName !== undefined ? r[colMap.companyName] || '—' : '—'}</td>
                          <td style={T.td}>{colMap.email !== undefined ? r[colMap.email] || '—' : '—'}</td>
                          <td style={T.td}>{colMap.phone !== undefined ? r[colMap.phone] || '—' : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', color: 'rgba(248,250,252,0.75)', marginBottom: '1rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={autoFollowUp}
              onChange={e => setAutoFollowUp(e.target.checked)}
            />
            Start automated email follow-up immediately after import
          </label>

          <button
            onClick={importLeads}
            disabled={loading || parsedCsv.rows.length === 0}
            style={{ ...T.btn, ...T.btnPrimary, display: 'inline-flex', alignItems: 'center', gap: '0.5rem', opacity: parsedCsv.rows.length === 0 ? 0.6 : 1 }}
          >
            {loading ? <><Loader size={15} />Importing…</> : <><Upload size={15} />Import &amp; Launch ({parsedCsv.rows.length} leads)</>}
          </button>
        </div>
      )}

      {/* Jobs table */}
      <div style={{ marginTop: '2rem' }}>
        <div style={T.sectionTitle}><Clock size={16} />Active Scrape Jobs</div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={T.th}>Query</th>
                <th style={T.th}>Location</th>
                <th style={T.th}>Status</th>
                <th style={T.th}>Leads</th>
                <th style={T.th}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map(j => (
                <tr key={j.id}>
                  <td style={T.td}>
                    <button 
                      onClick={() => onViewJobLeads(j.id)}
                      style={{ background: 'none', border: 'none', color: '#818cf8', cursor: 'pointer', padding: 0, font: 'inherit', textAlign: 'left', fontWeight: 600, textDecoration: 'underline' }}
                    >
                      {j.query || 'URL List'}
                    </button>
                    {j.error && (
                      <div style={{ fontSize: '0.72rem', color: 'rgba(248, 250, 252, 0.45)', marginTop: '4px', maxWidth: '280px', lineHeight: '1.4' }}>
                        💡 {j.error}
                      </div>
                    )}
                  </td>
                  <td style={T.td}>{j.location || '—'}</td>
                  <td style={T.td}><StatusBadge status={j.status} /></td>
                  <td style={T.td}>{j._count?.leads ?? j.leads?.length ?? 0}</td>
                  <td style={{ ...T.td, display: 'flex', gap: '0.4rem' }}>
                    <button
                      onClick={() => onViewJobLeads(j.id)}
                      title="View Leads"
                      style={{ ...T.btn, ...T.btnPrimary, padding: '4px 10px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'rgba(99,102,241,0.2)', border: '1px solid rgba(99,102,241,0.4)', color: '#a5b4fc' }}
                    >
                      <FolderOpen size={13} />
                    </button>
                    {(j.status === 'PENDING' || j.status === 'PROCESSING') && (
                      <button
                        onClick={() => stopJob(j.id)}
                        title="Stop Job"
                        style={{ ...T.btn, ...T.btnDanger, padding: '4px 10px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'rgba(239,68,68,0.12)', color: '#f87171', border: '1px solid rgba(239,68,68,0.25)' }}
                      >
                        <Square size={13} fill="#f87171" />
                      </button>
                    )}
                    <button
                      onClick={() => deleteJob(j.id)}
                      title="Delete Job"
                      style={{ ...T.btn, ...T.btnDanger, padding: '4px 10px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {jobs.length === 0 && <div style={T.emptyMsg}>No jobs yet. Start a discovery above.</div>}
      </div>
    </div>
  );
}
