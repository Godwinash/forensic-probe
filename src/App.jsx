import { useState, useEffect, useRef, useCallback } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine } from "recharts";

// ── Utils ──────────────────────────────────────────────────────────────────
const ANOMALY_THRESHOLD = 240000;
const INSTITUTIONS = ["ZENITH-FX","GTCO-WIRE","ACCESS-T1","UBA-SWIFT","FBNK-ACH","STANBIC-RT","ECOBANK-GL","OPAY-NET","KUDA-TRF","MONIEPOINT"];
const REGIONS = ["LAG","ABJ","PHC","KAN","IBD","ACC","NBO","JNB","CPT","DKR"];

let txnCounter = 1000;

function generateTxn(forceAnomaly = false) {
  const isAnomaly = forceAnomaly || Math.random() > 0.96;
  const amount = isAnomaly
    ? 240000 + Math.floor(Math.random() * 5000)
    : Math.floor(Math.random() * 180000) + 1000;
  return {
    id: `TXN-${(txnCounter++).toString(16).toUpperCase()}`,
    amount,
    institution: INSTITUTIONS[Math.floor(Math.random() * INSTITUTIONS.length)],
    region: REGIONS[Math.floor(Math.random() * REGIONS.length)],
    timestamp: Date.now(),
    isAnomaly,
  };
}

function detectAnomaly(value) {
  return value >= ANOMALY_THRESHOLD;
}

function fmt(n) {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n}`;
}

function fmtTime(ts) {
  return new Date(ts).toLocaleTimeString("en-US", { hour12: false });
}

// ── Keyframe styles injected once ────────────────────────────────────────
const STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=Share+Tech+Mono&family=Barlow+Condensed:wght@300;400;600;700&display=swap');

  * { box-sizing: border-box; margin: 0; padding: 0; }

  :root {
    --bg:       #060810;
    --surface:  #0b0f1a;
    --border:   #1a2235;
    --accent:   #00e5ff;
    --danger:   #ff2d55;
    --warn:     #ffaa00;
    --success:  #00ff88;
    --text:     #c8d8f0;
    --muted:    #4a5a78;
    --font-mono: 'Share Tech Mono', monospace;
    --font-ui:   'Barlow Condensed', sans-serif;
  }

  body { background: var(--bg); color: var(--text); }

  @keyframes pulse-ring {
    0%   { box-shadow: 0 0 0 0 rgba(255,45,85,0.7); }
    70%  { box-shadow: 0 0 0 18px rgba(255,45,85,0); }
    100% { box-shadow: 0 0 0 0 rgba(255,45,85,0); }
  }
  @keyframes scanline {
    0%   { transform: translateY(-100%); }
    100% { transform: translateY(100vh); }
  }
  @keyframes blink {
    0%,100% { opacity:1; } 50% { opacity:0; }
  }
  @keyframes slide-in {
    from { transform: translateX(40px); opacity:0; }
    to   { transform: translateX(0);    opacity:1; }
  }
  @keyframes glow-in {
    from { opacity:0; transform: scale(0.95); }
    to   { opacity:1; transform: scale(1); }
  }
  @keyframes ticker {
    0%   { opacity:0; transform:translateY(-6px); }
    10%  { opacity:1; transform:translateY(0); }
    90%  { opacity:1; transform:translateY(0); }
    100% { opacity:0; transform:translateY(6px); }
  }

  .scanline-overlay {
    position:fixed; inset:0; pointer-events:none; z-index:999; overflow:hidden;
  }
  .scanline-overlay::after {
    content:''; position:absolute; left:0; right:0; height:2px;
    background: linear-gradient(transparent, rgba(0,229,255,0.04), transparent);
    animation: scanline 6s linear infinite;
  }

  .card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 4px;
    position: relative;
    overflow: hidden;
  }
  .card::before {
    content:''; position:absolute; inset:0; pointer-events:none;
    background: linear-gradient(135deg, rgba(0,229,255,0.015) 0%, transparent 60%);
  }

  .card-label {
    font-family: var(--font-mono);
    font-size: 9px;
    letter-spacing: 0.2em;
    color: var(--muted);
    text-transform: uppercase;
    padding: 10px 14px 0;
  }

  .strike-active {
    animation: pulse-ring 1.4s ease-out infinite;
    border-color: var(--danger) !important;
    background: linear-gradient(135deg, #1a0008 0%, #0d0010 100%) !important;
  }

  .row-anomaly {
    background: rgba(255,45,85,0.08) !important;
    color: var(--danger) !important;
    animation: slide-in 0.3s ease-out;
  }
  .row-normal {
    animation: slide-in 0.3s ease-out;
  }

  .dot-blink { animation: blink 1s step-end infinite; }

  .metric-val {
    font-family: var(--font-mono);
    font-size: 26px;
    font-weight: 400;
    line-height: 1;
  }

  .header-title {
    font-family: var(--font-ui);
    font-size: 18px;
    font-weight: 700;
    letter-spacing: 0.25em;
    text-transform: uppercase;
    color: var(--accent);
  }

  .leak-amount {
    font-family: var(--font-mono);
    font-size: 48px;
    color: var(--danger);
    animation: glow-in 0.3s ease-out;
    text-shadow: 0 0 20px rgba(255,45,85,0.6), 0 0 40px rgba(255,45,85,0.3);
  }

  .stable-amount {
    font-family: var(--font-mono);
    font-size: 48px;
    color: var(--success);
    text-shadow: 0 0 20px rgba(0,255,136,0.4);
  }

  .log-entry {
    animation: ticker 4s ease-in-out forwards;
    font-family: var(--font-mono);
    font-size: 10px;
  }

  .scrollbar-hidden::-webkit-scrollbar { display:none; }
  .scrollbar-hidden { -ms-overflow-style:none; scrollbar-width:none; }

  .grid-corner {
    position: absolute;
    width: 8px; height: 8px;
    border-color: var(--accent);
    border-style: solid;
    opacity: 0.5;
  }
`;

// ── Sub-components ─────────────────────────────────────────────────────────

function GridCorners() {
  return (
    <>
      <div className="grid-corner" style={{top:0,left:0,borderWidth:'1px 0 0 1px'}} />
      <div className="grid-corner" style={{top:0,right:0,borderWidth:'1px 1px 0 0'}} />
      <div className="grid-corner" style={{bottom:0,left:0,borderWidth:'0 0 1px 1px'}} />
      <div className="grid-corner" style={{bottom:0,right:0,borderWidth:'0 1px 1px 0'}} />
    </>
  );
}

function StatusBadge({ active }) {
  return (
    <div style={{
      display:'flex', alignItems:'center', gap:6,
      fontFamily:'var(--font-mono)', fontSize:10,
      letterSpacing:'0.15em',
      color: active ? 'var(--danger)' : 'var(--success)',
      background: active ? 'rgba(255,45,85,0.1)' : 'rgba(0,255,136,0.08)',
      border: `1px solid ${active ? 'rgba(255,45,85,0.4)' : 'rgba(0,255,136,0.3)'}`,
      padding:'4px 10px', borderRadius:2,
    }}>
      <span className={active ? 'dot-blink' : ''} style={{
        width:6, height:6, borderRadius:'50%',
        background: active ? 'var(--danger)' : 'var(--success)',
        display:'inline-block',
      }} />
      {active ? 'LEAK DETECTED' : 'STREAM STABLE'}
    </div>
  );
}

function Header({ anomaly, txnRate }) {
  const now = new Date();
  return (
    <header style={{
      background:'var(--surface)',
      borderBottom:'1px solid var(--border)',
      padding:'0 20px',
      height:52,
      display:'flex', alignItems:'center', justifyContent:'space-between',
      position:'sticky', top:0, zIndex:100,
    }}>
      <div style={{display:'flex',alignItems:'center',gap:16}}>
        <div style={{
          width:28,height:28,
          border:'1px solid var(--accent)',
          display:'flex',alignItems:'center',justifyContent:'center',
          opacity:0.8,
        }}>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <circle cx="7" cy="7" r="5" stroke="var(--accent)" strokeWidth="1"/>
            <line x1="7" y1="2" x2="7" y2="12" stroke="var(--accent)" strokeWidth="1"/>
            <line x1="2" y1="7" x2="12" y2="7" stroke="var(--accent)" strokeWidth="1"/>
          </svg>
        </div>
        <span className="header-title">Forensic Probe</span>
        <span style={{fontFamily:'var(--font-mono)',fontSize:9,color:'var(--muted)',letterSpacing:'0.1em'}}>
          v2.4.1 · ADS-SHADOWBENCH
        </span>
      </div>
      <div style={{display:'flex',alignItems:'center',gap:16}}>
        <span style={{fontFamily:'var(--font-mono)',fontSize:9,color:'var(--muted)'}}>
          {now.toLocaleDateString('en-US',{month:'short',day:'2-digit',year:'numeric'})} · {now.toLocaleTimeString('en-US',{hour12:false})}
        </span>
        <span style={{fontFamily:'var(--font-mono)',fontSize:9,color:'var(--accent)'}}>
          {txnRate} TXN/S
        </span>
        <StatusBadge active={!!anomaly} />
      </div>
    </header>
  );
}

function MetricCard({ label, value, sub, color }) {
  return (
    <div className="card" style={{padding:'14px 16px',position:'relative'}}>
      <GridCorners />
      <div className="card-label">{label}</div>
      <div className="metric-val" style={{color: color||'var(--text)',marginTop:8}}>{value}</div>
      {sub && <div style={{fontFamily:'var(--font-mono)',fontSize:9,color:'var(--muted)',marginTop:4}}>{sub}</div>}
    </div>
  );
}

function DataStreamPanel({ stream }) {
  const tbodyRef = useRef(null);
  useEffect(() => {
    if (tbodyRef.current) tbodyRef.current.scrollTop = 0;
  }, [stream.length]);

  return (
    <div className="card" style={{display:'flex',flexDirection:'column',height:'100%'}}>
      <GridCorners />
      <div style={{padding:'10px 14px 6px',borderBottom:'1px solid var(--border)',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
        <span className="card-label" style={{padding:0}}>Live Transaction Stream</span>
        <span style={{fontFamily:'var(--font-mono)',fontSize:9,color:'var(--accent)'}}>
          ● LIVE
        </span>
      </div>
      <div ref={tbodyRef} className="scrollbar-hidden" style={{overflowY:'auto',flex:1}}>
        <table style={{width:'100%',borderCollapse:'collapse',fontSize:11}}>
          <thead>
            <tr style={{borderBottom:'1px solid var(--border)'}}>
              {['TXN ID','INSTITUTION','REGION','AMOUNT','TIME'].map(h => (
                <th key={h} style={{
                  padding:'6px 10px', textAlign:'left',
                  fontFamily:'var(--font-mono)', fontSize:8,
                  color:'var(--muted)', letterSpacing:'0.12em',
                  fontWeight:400, whiteSpace:'nowrap',
                  position:'sticky',top:0,background:'var(--surface)',
                }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {stream.map((t,i) => (
              <tr key={t.id} className={t.isAnomaly ? 'row-anomaly' : 'row-normal'}
                style={{
                  borderBottom:'1px solid rgba(26,34,53,0.5)',
                  opacity: Math.max(0.3, 1 - i * 0.04),
                }}>
                <td style={{padding:'5px 10px',fontFamily:'var(--font-mono)',fontSize:10,color:t.isAnomaly?'var(--danger)':'var(--accent)',whiteSpace:'nowrap'}}>{t.id}</td>
                <td style={{padding:'5px 10px',fontFamily:'var(--font-mono)',fontSize:10,whiteSpace:'nowrap'}}>{t.institution}</td>
                <td style={{padding:'5px 10px',fontFamily:'var(--font-mono)',fontSize:10,color:'var(--muted)'}}>{t.region}</td>
                <td style={{padding:'5px 10px',fontFamily:'var(--font-mono)',fontSize:11,fontWeight:600,whiteSpace:'nowrap',
                  color:t.isAnomaly?'var(--danger)':'var(--text)'}}>
                  {fmt(t.amount)}
                  {t.isAnomaly && <span style={{marginLeft:6,fontSize:8,color:'var(--danger)',letterSpacing:'0.1em'}}>⚠ FLAG</span>}
                </td>
                <td style={{padding:'5px 10px',fontFamily:'var(--font-mono)',fontSize:9,color:'var(--muted)',whiteSpace:'nowrap'}}>{fmtTime(t.timestamp)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StrikeZonePanel({ anomaly, leakCount, lastSeen }) {
  const active = !!anomaly;
  return (
    <div className={`card strike-zone ${active ? 'strike-active' : ''}`}
      style={{display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',
        padding:'24px 20px',gap:12,minHeight:220,textAlign:'center',position:'relative'}}>
      <GridCorners />

      <div style={{fontFamily:'var(--font-mono)',fontSize:8,letterSpacing:'0.3em',
        color: active?'var(--danger)':'var(--muted)',textTransform:'uppercase'}}>
        ◈ Strike Zone Monitor ◈
      </div>

      {active ? (
        <>
          <div className="leak-amount">{fmt(anomaly.amount)}</div>
          <div style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--danger)',
            letterSpacing:'0.2em',textTransform:'uppercase'}}>
            ⚠ LOGIC LEAK DETECTED
          </div>
          <div style={{fontFamily:'var(--font-mono)',fontSize:9,color:'rgba(255,45,85,0.6)',marginTop:4}}>
            {anomaly.id} · {anomaly.institution} · {anomaly.region}
          </div>
          <div style={{fontFamily:'var(--font-mono)',fontSize:8,color:'rgba(255,45,85,0.4)',marginTop:2}}>
            FLAGGED AT {fmtTime(anomaly.timestamp)}
          </div>
        </>
      ) : (
        <>
          <div className="stable-amount">——</div>
          <div style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--success)',
            letterSpacing:'0.2em'}}>
            ALL CLEAR
          </div>
          <div style={{fontFamily:'var(--font-mono)',fontSize:8,color:'var(--muted)',marginTop:4}}>
            THRESHOLD: {fmt(ANOMALY_THRESHOLD)} · MONITORING ACTIVE
          </div>
        </>
      )}

      <div style={{
        marginTop:8, width:'100%',
        borderTop:'1px solid rgba(255,255,255,0.05)',
        paddingTop:10,
        display:'flex',justifyContent:'space-between',
      }}>
        <div style={{textAlign:'left'}}>
          <div style={{fontFamily:'var(--font-mono)',fontSize:8,color:'var(--muted)',letterSpacing:'0.1em'}}>TOTAL LEAKS</div>
          <div style={{fontFamily:'var(--font-mono)',fontSize:18,color:leakCount>0?'var(--danger)':'var(--muted)'}}>{leakCount}</div>
        </div>
        <div style={{textAlign:'right'}}>
          <div style={{fontFamily:'var(--font-mono)',fontSize:8,color:'var(--muted)',letterSpacing:'0.1em'}}>LAST SEEN</div>
          <div style={{fontFamily:'var(--font-mono)',fontSize:10,color:'var(--muted)'}}>{lastSeen || '—'}</div>
        </div>
      </div>
    </div>
  );
}

const CustomTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div style={{
      background:'#0d1120', border:'1px solid var(--border)',
      padding:'6px 10px', fontFamily:'var(--font-mono)', fontSize:9,
      color:'var(--text)',
    }}>
      <div style={{color:'var(--muted)',marginBottom:2}}>{d.time}</div>
      <div style={{color: d.anomaly ? 'var(--danger)' : 'var(--accent)'}}>{fmt(d.value)}</div>
    </div>
  );
};

function ChartPanel({ chartData }) {
  const hasAnomaly = chartData.some(d => d.anomaly);
  return (
    <div className="card" style={{padding:'10px 4px 6px',height:'100%'}}>
      <GridCorners />
      <div style={{padding:'0 10px 8px',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
        <span className="card-label" style={{padding:0}}>Transaction Value · Time Series</span>
        {hasAnomaly && (
          <span style={{fontFamily:'var(--font-mono)',fontSize:8,color:'var(--danger)',letterSpacing:'0.1em'}}>
            ⚠ ANOMALY SPIKE
          </span>
        )}
      </div>
      <ResponsiveContainer width="100%" height={160}>
        <LineChart data={chartData} margin={{top:4,right:16,left:0,bottom:0}}>
          <XAxis dataKey="time" tick={{fontFamily:'var(--font-mono)',fontSize:8,fill:'#4a5a78'}}
            axisLine={{stroke:'#1a2235'}} tickLine={false} interval="preserveStartEnd" />
          <YAxis tickFormatter={v=>fmt(v)} tick={{fontFamily:'var(--font-mono)',fontSize:8,fill:'#4a5a78'}}
            axisLine={false} tickLine={false} width={50} />
          <Tooltip content={<CustomTooltip />} />
          <ReferenceLine y={ANOMALY_THRESHOLD} stroke="rgba(255,45,85,0.3)"
            strokeDasharray="4 4" label={{value:'THRESHOLD',position:'insideTopRight',
              style:{fontFamily:'var(--font-mono)',fontSize:7,fill:'rgba(255,45,85,0.5)'}}} />
          <Line type="monotone" dataKey="value" stroke="var(--accent)"
            strokeWidth={1.5} dot={false}
            activeDot={{r:3,fill:'var(--accent)'}} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function LeakLogPanel({ log }) {
  return (
    <div className="card" style={{padding:'10px 14px',height:'100%'}}>
      <GridCorners />
      <div className="card-label" style={{marginBottom:8}}>Anomaly Log</div>
      <div className="scrollbar-hidden" style={{overflowY:'auto',maxHeight:120,display:'flex',flexDirection:'column',gap:4}}>
        {log.length === 0 ? (
          <div style={{fontFamily:'var(--font-mono)',fontSize:9,color:'var(--muted)'}}>No anomalies recorded.</div>
        ) : [...log].reverse().map((entry,i) => (
          <div key={i} style={{
            fontFamily:'var(--font-mono)',fontSize:9,
            color:'var(--danger)', opacity: Math.max(0.4, 1 - i*0.12),
            display:'flex',justifyContent:'space-between',gap:12,
          }}>
            <span>{entry.id}</span>
            <span>{entry.institution}</span>
            <span style={{color:'rgba(255,45,85,0.6)'}}>{fmt(entry.amount)}</span>
            <span style={{color:'var(--muted)'}}>{fmtTime(entry.timestamp)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Main Dashboard ─────────────────────────────────────────────────────────
export default function ForensicProbe() {
  const [stream, setStream] = useState(() => Array.from({length:18}, generateTxn));
  const [anomaly, setAnomaly] = useState(null);
  const [leakLog, setLeakLog] = useState([]);
  const [chartData, setChartData] = useState(() =>
    Array.from({length:20}, (_,i) => {
      const v = Math.floor(Math.random()*150000)+5000;
      return { time: `T-${20-i}`, value:v, anomaly:false };
    })
  );
  const [totalVolume, setTotalVolume] = useState(0);
  const [txnCount, setTxnCount] = useState(0);
  const [txnRate] = useState(1);
  const anomalyTimer = useRef(null);

  const tick = useCallback(() => {
    const txn = generateTxn();
    const isLeak = detectAnomaly(txn.amount);

    setStream(prev => [txn, ...prev.slice(0, 29)]);
    setTotalVolume(prev => prev + txn.amount);
    setTxnCount(prev => prev + 1);

    setChartData(prev => {
      const next = [...prev.slice(-29), {
        time: fmtTime(txn.timestamp),
        value: txn.amount,
        anomaly: isLeak,
      }];
      return next;
    });

    if (isLeak) {
      setAnomaly(txn);
      setLeakLog(prev => [...prev.slice(-19), txn]);
      clearTimeout(anomalyTimer.current);
      anomalyTimer.current = setTimeout(() => setAnomaly(null), 4000);
    }
  }, []);

  useEffect(() => {
    const id = setInterval(tick, 950);
    return () => { clearInterval(id); clearTimeout(anomalyTimer.current); };
  }, [tick]);

  const avgValue = txnCount > 0 ? Math.floor(totalVolume / txnCount) : 0;

  return (
    <>
      <style>{STYLES}</style>
      <div className="scanline-overlay" />
      <div style={{
        minHeight:'100vh', background:'var(--bg)',
        display:'flex', flexDirection:'column',
        fontFamily:'var(--font-ui)',
      }}>
        <Header anomaly={anomaly} txnRate={txnRate} />

        <div style={{padding:'16px', flex:1, display:'flex', flexDirection:'column', gap:12}}>

          {/* Metrics row */}
          <div style={{display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:10}}>
            <MetricCard label="Total Volume" value={fmt(totalVolume)} sub={`${txnCount} transactions`} color="var(--accent)" />
            <MetricCard label="Avg Tx Value" value={fmt(avgValue)} sub="rolling mean" />
            <MetricCard label="Logic Leaks" value={leakLog.length} sub={`threshold ${fmt(ANOMALY_THRESHOLD)}`} color={leakLog.length>0?'var(--danger)':'var(--success)'} />
            <MetricCard label="Stream Status" value={anomaly ? 'BREACH' : 'NOMINAL'} sub={anomaly ? anomaly.id : 'all systems go'} color={anomaly?'var(--danger)':'var(--success)'} />
          </div>

          {/* Main panels */}
          <div style={{display:'grid', gridTemplateColumns:'1fr 320px', gap:12, flex:1}}>

            {/* Left column */}
            <div style={{display:'flex', flexDirection:'column', gap:12}}>
              <div style={{flex:'0 0 auto', height:220}}>
                <DataStreamPanel stream={stream} />
              </div>
              <div style={{flex:1, minHeight:200}}>
                <ChartPanel chartData={chartData} />
              </div>
              <div style={{flex:'0 0 auto'}}>
                <LeakLogPanel log={leakLog} />
              </div>
            </div>

            {/* Right column — Strike Zone */}
            <div style={{display:'flex', flexDirection:'column', gap:12}}>
              <StrikeZonePanel
                anomaly={anomaly}
                leakCount={leakLog.length}
                lastSeen={leakLog.length > 0 ? fmtTime(leakLog[leakLog.length-1].timestamp) : null}
              />
              {/* System info */}
              <div className="card" style={{padding:'12px 14px',flex:1}}>
                <GridCorners />
                <div className="card-label" style={{marginBottom:10}}>System Parameters</div>
                {[
                  ['Probe ID', 'FP-2024-ADS'],
                  ['Threshold', fmt(ANOMALY_THRESHOLD)],
                  ['Interval', '950ms'],
                  ['Mode', 'FORENSIC'],
                  ['Protocol', 'ADS-SDB/v2'],
                  ['Jurisdiction', 'PAN-AFRICA'],
                ].map(([k,v]) => (
                  <div key={k} style={{
                    display:'flex',justifyContent:'space-between',
                    borderBottom:'1px solid rgba(26,34,53,0.7)',
                    padding:'5px 0',
                  }}>
                    <span style={{fontFamily:'var(--font-mono)',fontSize:9,color:'var(--muted)',letterSpacing:'0.1em'}}>{k}</span>
                    <span style={{fontFamily:'var(--font-mono)',fontSize:9,color:'var(--text)'}}>{v}</span>
                  </div>
                ))}
              </div>
            </div>

          </div>
        </div>

        {/* Footer */}
        <footer style={{
          borderTop:'1px solid var(--border)',
          padding:'8px 20px',
          display:'flex',justifyContent:'space-between',alignItems:'center',
        }}>
          <span style={{fontFamily:'var(--font-mono)',fontSize:8,color:'var(--muted)',letterSpacing:'0.15em'}}>
            AFRICAN DATA STRATEGIST · FORENSIC PROBE · CONFIDENTIAL
          </span>
          <span style={{fontFamily:'var(--font-mono)',fontSize:8,color:'var(--muted)'}}>
            © 2026 ADS · ALL RIGHTS RESERVED
          </span>
        </footer>
      </div>
    </>
  );
}
