import { useState, useEffect } from 'react'
import './App.css'

function App() {
  const [activeTab, setActiveTab] = useState('dashboard') // 'new' or 'dashboard'
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({ location: '', business_type: 'Restaurant', target_count: 3 })
  const [activeBusinessType, setActiveBusinessType] = useState('Restaurant');
  const [leads, setLeads] = useState([])
  const [filter, setFilter] = useState('all') // 'all', '7days', '30days'
  const [refreshTrigger, setRefreshTrigger] = useState(0)

  const API_URL = 'http://localhost:3000'

  const PREDEFINED_TYPES = ['Restaurant', 'Gym', 'Dentist', 'Plumber', 'Real Estate Agent', 'Hair Salon', 'Lawyer', 'Mechanic', 'Bakery', 'Coffee Shop'];

  // Fetch verified drafts
  useEffect(() => {
    fetch(`${API_URL}/drafts/verified`)
      .then(res => res.json())
      .then(data => setLeads(data))
      .catch(err => console.error('Error fetching leads:', err))
  }, [activeTab, refreshTrigger])

  const handleCreate = async (e) => {
    e.preventDefault()
    setLoading(true)
    try {
      const res = await fetch(`${API_URL}/campaign/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      const data = await res.json()
      if (data.success) {
        alert(`Campaign Created! Worker is mining... Check dashboard shortly.`)
        setActiveTab('dashboard')
        setRefreshTrigger(prev => prev + 1)
      } else {
        alert('Error: ' + data.error)
      }
    } catch (err) {
      console.error(err)
      alert('Error connecting to backend')
    }
    setLoading(false)
  }

  const handleToggleContacted = async (leadId, currentStatus) => {
    // Optimistic update
    const newStatus = !currentStatus;
    setLeads(prev => prev.map(l => l.id === leadId ? { ...l, contacted: newStatus } : l));

    try {
      await fetch(`${API_URL}/leads/${leadId}/toggle-contacted`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contacted: newStatus })
      });
    } catch (err) {
      console.error('Error updating status:', err);
      // Revert on error
      setLeads(prev => prev.map(l => l.id === leadId ? { ...l, contacted: currentStatus } : l));
    }
  }

  const copyToClipboard = (text, type) => {
    navigator.clipboard.writeText(text)
    alert(`${type} Copied!`)
  }

  const handleBusinessTypeChange = (e) => {
    const value = e.target.value;
    setActiveBusinessType(value);
    if (value !== 'Others') {
      setFormData({ ...formData, business_type: value });
    } else {
      setFormData({ ...formData, business_type: '' });
    }
  };

  // Filter Logic
  const filteredLeads = leads.filter(lead => {
    // Time Filter
    const date = new Date(lead.created_at);
    const now = new Date();
    const diffTime = Math.abs(now - date);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    let passTime = true;
    if (filter === '7days') passTime = diffDays <= 7;
    if (filter === '30days') passTime = diffDays <= 30;

    // Status Filter (Sent/Not Sent)
    // Check complex filter strings like 'sent' or 'notsent'
    // We reusing the 'filter' state, but ideally we should split or allow multiple.
    // For simplicity, let's treat filter as a single select mode
    if (filter === 'sent') return lead.contacted;
    if (filter === 'notsent') return !lead.contacted;

    return passTime;
  });

  const handleArchive = async (leadId) => {
    // Optimistic remove
    setLeads(prev => prev.filter(l => l.id !== leadId));
    try {
      await fetch(`${API_URL}/leads/${leadId}/archive`, { method: 'POST' });
    } catch (err) {
      console.error("Error archiving", err);
      setRefreshTrigger(p => p + 1); // Revert on error
    }
  };

  const openWhatsApp = (number, text) => {
    if (!number) {
      // Fallback to manual mode if you want, or just alert
      alert("No phone number available for this lead. Check Maps manually.");
      return;
    }
    // Clean number: remove dashes, spaces, parentheses, +
    const cleanNumber = number.replace(/\D/g, '');
    const encodedText = encodeURIComponent(text);
    window.open(`https://wa.me/${cleanNumber}?text=${encodedText}`, '_blank');
  };

  return (
    <div className="container">
      <header style={{ marginBottom: '2rem', textAlign: 'center' }}>
        <h1 className="gradient-text" style={{ fontSize: '3rem', marginBottom: '0.5rem' }}>LBIOS</h1>
        <p style={{ color: 'var(--text-muted)' }}>Local Business Intelligence Outreach System</p>
      </header>

      {/* Main Tabs */}
      <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', marginBottom: '2rem' }}>
        <button
          onClick={() => setActiveTab('dashboard')}
          className={`btn ${activeTab === 'dashboard' ? 'btn-primary' : ''}`}
          style={{ background: activeTab === 'dashboard' ? '' : 'rgba(255,255,255,0.05)' }}
        >
          📊 Leads Dashboard
        </button>
        <button
          onClick={() => setActiveTab('new')}
          className={`btn ${activeTab === 'new' ? 'btn-primary' : ''}`}
          style={{ background: activeTab === 'new' ? '' : 'rgba(255,255,255,0.05)' }}
        >
          🚀 New Campaign
        </button>
      </div>

      {activeTab === 'new' ? (
        <div className="card" style={{ maxWidth: '600px', margin: '0 auto' }}>
          <h2>Launch New Campaign</h2>
          <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <div>
              <label>Target Location</label>
              <input
                type="text"
                placeholder="e.g. Austin, TX"
                value={formData.location}
                onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                required
                className="input-field"
              />
            </div>

            <div>
              <label>Business Niche</label>
              <select
                value={activeBusinessType}
                onChange={handleBusinessTypeChange}
                className="input-field"
              >
                {PREDEFINED_TYPES.map(type => (
                  <option key={type} value={type}>{type}</option>
                ))}
                <option value="Others">Others (Type Custom)</option>
              </select>

              {activeBusinessType === 'Others' && (
                <input
                  type="text"
                  placeholder="Enter Custom Business Type"
                  value={formData.business_type}
                  onChange={(e) => setFormData({ ...formData, business_type: e.target.value })}
                  required
                  className="input-field"
                  style={{ marginTop: '0.5rem', borderColor: '#6366f1' }}
                  autoFocus
                />
              )}
            </div>

            <div>
              <label>Target Leads</label>
              <input
                type="number"
                placeholder="3"
                value={formData.target_count || 3}
                onChange={(e) => setFormData({ ...formData, target_count: parseInt(e.target.value) })}
                className="input-field"
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Initializing...' : 'Start Mining'}
            </button>
          </form>
        </div>
      ) : (
        <div className="grid">
          {/* Filters */}
          <div className="filter-bar" style={{ gridColumn: '1 / -1', display: 'flex', gap: '0.5rem', marginBottom: '1rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
            <span style={{ alignSelf: 'center', color: 'var(--text-muted)', marginRight: '0.5rem' }}>Filter:</span>
            <button onClick={() => setFilter('all')} className={`btn-small ${filter === 'all' ? 'active-filter' : ''}`}>All</button>
            <button onClick={() => setFilter('notsent')} className={`btn-small ${filter === 'notsent' ? 'active-filter' : ''}`}>Not Sent</button>
            <button onClick={() => setFilter('sent')} className={`btn-small ${filter === 'sent' ? 'active-filter' : ''}`}>Sent</button>
            <div style={{ width: '1px', background: 'var(--border)', margin: '0 0.5rem' }}></div>
            <button onClick={() => setFilter('7days')} className={`btn-small ${filter === '7days' ? 'active-filter' : ''}`}>Last 7 Days</button>
            <button onClick={() => setFilter('30days')} className={`btn-small ${filter === '30days' ? 'active-filter' : ''}`}>Last Month</button>
          </div>

          {filteredLeads.length === 0 ? (
            <div className="card" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '3rem' }}>
              <h3>No verified leads use this filter</h3>
              <p>Try changing the filter or start a new campaign.</p>
            </div>
          ) : (
            filteredLeads.map(lead => (
              <div key={lead.id} className={`card lead-card ${lead.contacted ? 'contacted-card' : ''}`}>
                <div className="lead-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <h3>{lead.name}</h3>
                    <span className="badge">✅ Verified</span>
                  </div>

                  <label className="toggle-switch">
                    <input
                      type="checkbox"
                      checked={!!lead.contacted}
                      onChange={() => handleToggleContacted(lead.id, !!lead.contacted)}
                    />
                    <span className="slider"></span>
                    <span className="label-text">{lead.contacted ? 'Sent' : 'Mark Sent'}</span>
                  </label>
                </div>

                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>📍 {lead.address || 'Location Unknown'}</p>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>📞 {lead.phone || 'No Phone Verified'}</p>
                <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', marginBottom: '1rem' }}>
                  <a href={lead.google_maps_url} target="_blank" rel="noreferrer" style={{ color: '#6366f1', fontSize: '0.9rem' }}>View on Maps ↗</a>
                  <button onClick={() => handleArchive(lead.id)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.9rem' }}>🗑️ Discard</button>
                </div>

                <div className="action-buttons" style={{ display: 'grid', gap: '1rem' }}>
                  <div className="copy-section">
                    <h4>💬 WhatsApp / DM</h4>
                    <textarea
                      readOnly
                      value={lead.whatsapp_body}
                      style={{ width: '100%', background: 'transparent', color: 'var(--text-muted)', border: 'none', resize: 'none', height: '80px', marginBottom: '0.5rem' }}
                    />
                    <div className="button-group">
                      <button
                        onClick={() => openWhatsApp(lead.phone, lead.whatsapp_body)}
                        className="btn-small whatsapp-btn"
                        title={lead.phone ? `Chat with ${lead.phone}` : 'No Phone Number'}
                      >
                        🚀 Open WhatsApp Chat
                      </button>
                      <button onClick={() => copyToClipboard(lead.whatsapp_body, 'WhatsApp Message')} className="btn-small">Copy Text</button>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}

export default App
