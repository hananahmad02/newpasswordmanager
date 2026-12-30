import { useCallback, useEffect, useState } from "react";
import { api } from "../api.js";

const DEFAULT_OPTIONS = {
  length: 20,
  includeLowercase: true,
  includeUppercase: true,
  includeNumbers: true,
  includeSymbols: true,
  excludeAmbiguous: false,
};

export default function Generator({ user, preferences, onSaved, onNeedAuth, onToast }) {
  const [options, setOptions] = useState(DEFAULT_OPTIONS);
  const [password, setPassword] = useState("");
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (preferences) {
      setOptions((current) => ({ ...current, ...preferences }));
    }
  }, [preferences]);

  const generate = useCallback(async (nextOptions) => {
    setLoading(true);
    setError("");
    try {
      const data = await api("/api/generate", {
        method: "POST",
        body: nextOptions,
      });
      setPassword(data.password);
      setAnalysis(data.analysis);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    generate(preferences || DEFAULT_OPTIONS);
  }, [generate, preferences]);

  const update = (patch) => {
    setOptions((current) => ({ ...current, ...patch }));
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(password);
      onToast("Copied to clipboard", "success");
    } catch {
      onToast("Could not copy", "error");
    }
  };

  const save = async () => {
    if (!user) {
      onNeedAuth();
      return;
    }
    setSaving(true);
    try {
      const data = await api("/api/preferences", {
        method: "PUT",
        body: { preferences: options },
      });
      onSaved(data.preferences);
      onToast("Preferences saved", "success");
    } catch (err) {
      onToast(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="card" aria-labelledby="generator-title">
      <div className="card-head">
        <h2 id="generator-title">Password generator</h2>
        <p>Create a secure password and save your preferred settings.</p>
      </div>

      <div className="field">
        <div className="field-row">
          <label htmlFor="generated-password">Generated password</label>
          <button type="button" className="ghost small" onClick={copy} disabled={!password}>
            Copy
          </button>
        </div>
        <div className="input-wrap monospace">
          <input
            id="generated-password"
            value={password}
            readOnly
            placeholder="Generating..."
            spellCheck="false"
          />
          <button type="button" className="primary small" onClick={() => generate(options)} disabled={loading}>
            {loading ? "Generating..." : "Generate"}
          </button>
        </div>
      </div>

      {analysis ? (
        <div className={`mini-strength score-${analysis.score}`}>
          <span className="dot" />
          <span>{analysis.label}</span>
          <span className="muted">{analysis.entropyBits} bits · {analysis.crackTime.display}</span>
        </div>
      ) : null}

      <div className="field">
        <div className="field-row">
          <label htmlFor="length">Length: {options.length}</label>
          <input
            className="number"
            id="length-number"
            type="number"
            min="8"
            max="128"
            value={options.length}
            onChange={(event) => {
              const value = Number(event.target.value);
              if (Number.isInteger(value) && value >= 8 && value <= 128) {
                update({ length: value });
              }
            }}
          />
        </div>
        <input
          id="length"
          type="range"
          min="8"
          max="128"
          value={options.length}
          onChange={(event) => update({ length: Number(event.target.value) })}
        />
      </div>

      <div className="toggles">
        <label className="switch">
          <input
            type="checkbox"
            checked={options.includeLowercase}
            onChange={(event) => update({ includeLowercase: event.target.checked })}
          />
          <span>Lowercase</span>
        </label>
        <label className="switch">
          <input
            type="checkbox"
            checked={options.includeUppercase}
            onChange={(event) => update({ includeUppercase: event.target.checked })}
          />
          <span>Uppercase</span>
        </label>
        <label className="switch">
          <input
            type="checkbox"
            checked={options.includeNumbers}
            onChange={(event) => update({ includeNumbers: event.target.checked })}
          />
          <span>Numbers</span>
        </label>
        <label className="switch">
          <input
            type="checkbox"
            checked={options.includeSymbols}
            onChange={(event) => update({ includeSymbols: event.target.checked })}
          />
          <span>Symbols</span>
        </label>
        <label className="switch">
          <input
            type="checkbox"
            checked={options.excludeAmbiguous}
            onChange={(event) => update({ excludeAmbiguous: event.target.checked })}
          />
          <span>Exclude ambiguous</span>
        </label>
      </div>

      {error ? <p className="error">{error}</p> : null}

      <div className="actions">
        <button type="button" className="primary" onClick={save} disabled={saving}>
          {saving ? "Saving..." : user ? "Save preferences" : "Sign in to save"}
        </button>
        <button type="button" className="ghost" onClick={() => generate(options)} disabled={loading}>
          Regenerate
        </button>
      </div>

      {user ? (
        <p className="muted small-note">Settings are saved to your account, not the password itself.</p>
      ) : null}
    </section>
  );
}
