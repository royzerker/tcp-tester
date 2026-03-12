'use client';

import { useState, useRef } from 'react';
import s from './page.module.css';

interface HistoryEntry {
  id: number;
  timestamp: string;
  pattern: string;
  port: number;
  request: unknown;
  response: unknown;
  status: 'success' | 'error';
  duration: number;
}

export default function Home() {
  const [host, setHost] = useState('localhost');
  const [port, setPort] = useState('');
  const [messagePattern, setMessagePattern] = useState('');
  const [body, setBody] = useState('{}');
  const [response, setResponse] = useState('');
  const [responseStatus, setResponseStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const idRef = useRef(0);

  const send = async () => {
    setLoading(true);
    setResponse('');
    setResponseStatus('idle');
    const start = performance.now();

    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(body);
    } catch {
      setResponse('Invalid JSON in body');
      setResponseStatus('error');
      setLoading(false);
      return;
    }

    try {
      const res = await fetch('/api/tcp-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          host,
          port: Number(port),
          messagePattern,
          body: parsedBody,
        }),
      });

      const data = await res.json();
      const duration = Math.round(performance.now() - start);
      setResponse(JSON.stringify(data, null, 2));
      setResponseStatus(res.ok ? 'success' : 'error');

      setHistory((prev) => [
        {
          id: ++idRef.current,
          timestamp: new Date().toLocaleTimeString(),
          pattern: messagePattern,
          port: Number(port),
          request: parsedBody,
          response: data,
          status: res.ok ? 'success' : 'error',
          duration,
        },
        ...prev.slice(0, 49),
      ]);
    } catch (err) {
      const duration = Math.round(performance.now() - start);
      const msg = err instanceof Error ? err.message : 'Unknown error';
      setResponse(msg);
      setResponseStatus('error');

      setHistory((prev) => [
        {
          id: ++idRef.current,
          timestamp: new Date().toLocaleTimeString(),
          pattern: messagePattern,
          port: Number(port),
          request: parsedBody,
          response: msg,
          status: 'error',
          duration,
        },
        ...prev.slice(0, 49),
      ]);
    } finally {
      setLoading(false);
    }
  };

  const loadFromHistory = (entry: HistoryEntry) => {
    setPort(String(entry.port));
    setMessagePattern(entry.pattern);
    setBody(JSON.stringify(entry.request, null, 2));
    setResponse(JSON.stringify(entry.response, null, 2));
    setResponseStatus(entry.status === 'success' ? 'success' : 'error');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && port && messagePattern && !loading) {
      send();
    }
  };

  const responseClass =
    responseStatus === 'error'
      ? s.responseError
      : responseStatus === 'success'
        ? s.responseBox
        : s.responseEmpty;

  return (
    <div className={s.app} onKeyDown={handleKeyDown}>
      <header className={s.header}>
        <div className={s.logo}>T</div>
        <h1 className={s.title}>TCP Tester</h1>
      </header>

      <div className={s.layout}>
        <div className={s.panel}>
          <h2 className={s.panelTitle}>Request</h2>

          <div className={s.fieldRow}>
            <div className={s.field} style={{ flex: 2 }}>
              <label className={s.label}>Host</label>
              <input
                className={s.input}
                value={host}
                onChange={(e) => setHost(e.target.value)}
                placeholder="localhost"
              />
            </div>
            <div className={s.field} style={{ flex: 1 }}>
              <label className={s.label}>Port</label>
              <input
                className={s.input}
                type="number"
                value={port}
                onChange={(e) => setPort(e.target.value)}
                placeholder="3001"
              />
            </div>
          </div>

          <div className={s.field}>
            <label className={s.label}>Message Pattern</label>
            <input
              className={s.input}
              value={messagePattern}
              onChange={(e) => setMessagePattern(e.target.value)}
              placeholder='{"cmd": "get_users"}'
            />
          </div>

          <div className={s.field}>
            <label className={s.label}>Body (JSON)</label>
            <textarea
              className={s.textarea}
              rows={8}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="{}"
              spellCheck={false}
            />
          </div>

          <button
            className={s.sendBtn}
            onClick={send}
            disabled={loading || !port || !messagePattern}
          >
            {loading ? 'Sending...' : 'Send TCP Message'}
          </button>
        </div>

        <div className={s.panel}>
          <h2 className={s.panelTitle}>
            Response
            {responseStatus !== 'idle' && (
              <span
                className={
                  responseStatus === 'success' ? s.statusDotSuccess : s.statusDotError
                }
                style={{ marginLeft: 8 }}
              />
            )}
          </h2>
          <pre className={responseClass}>
            {response || 'Waiting for request...'}
          </pre>
        </div>
      </div>

      {history.length > 0 && (
        <div className={s.historyPanel}>
          <h2 className={s.panelTitle}>History</h2>
          <div className={s.historyList}>
            {history.map((entry) => (
              <div
                key={entry.id}
                className={entry.status === 'success' ? s.historySuccess : s.historyError}
                onClick={() => loadFromHistory(entry)}
              >
                <span
                  className={
                    entry.status === 'success' ? s.statusDotSuccess : s.statusDotError
                  }
                />
                <span className={s.historyTime}>{entry.timestamp}</span>
                <span className={s.historyPattern}>{entry.pattern}</span>
                <span className={s.historyPort}>:{entry.port}</span>
                <span className={s.historyDuration}>{entry.duration}ms</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
