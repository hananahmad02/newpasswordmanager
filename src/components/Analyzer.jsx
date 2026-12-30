import { useEffect, useState } from "react";
import { api } from "../api.js";

const DEFAULT_RESULT = null;

export default function Analyzer() {
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [result, setResult] = useState(DEFAULT_RESULT);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!password) {
      setResult(DEFAULT_RESULT);
      setError("");
      return;
    }

    let active = true;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const data = await api("/api/analyze", {
          method: "POST",
          body: { password },
        });
        if (active) {
          setResult(data.analysis);
          setError("");
        }
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [password]);

  const score = result?.score ?? -1;
  const barClass = score >= 0 ? `score-${score}` : "";

  return (
    <section className="card" aria-labelledby="analyzer-title">
      <div className="card-head">
        <h2 id="analyzer-title">Password analyzer</h2>
        <p>Check strength, weaknesses and recommendations.</p>
      </div>

      <div className="field">
        <label htmlFor="analyzer-password">Password</label>
        <div className="input-wrap">
          <input
            id="analyzer-password"
            type={show ? "text" : "password"}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Type or paste a password"
            autoComplete="off"
            spellCheck="false"
          />
          <button type="button" className="ghost small" onClick={() => setShow((s) => !s)}>
            {show ? "Hide" : "Show"}
          </button>
        </div>
      </div>

      {error ? <p className="error">{error}</p> : null}

      {!result && !error ? (
        <div className="empty">Start typing to see the strength result.</div>
      ) : null}

      {result ? (
        <div className="result">
          <div className="strength">
            <div className="strength-meta">
              <span className={`label score-${result.score}`}>{result.label}</span>
              <span>{result.entropyBits} bits entropy</span>
            </div>
            <div className={`bars ${barClass}`} aria-hidden="true">
              {[0, 1, 2, 3, 4].map((index) => (
                <span key={index} className={`bar ${index <= result.score ? "active" : ""}`} />
              ))}
            </div>
            <p className="crack">
              Estimated crack time: <strong>{result.crackTime.display}</strong>
              <span className="muted"> · {result.crackTime.assumption}</span>
            </p>
          </div>

          <div className="grid-2">
            <div>
              <h3>Checks</h3>
              <ul className="checks">
                {result.checks.map((check) => (
                  <li key={check.id} className={check.passed ? "pass" : "fail"}>
                    {check.passed ? "✓" : "✕"}
                    <span>{check.label}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3>Recommendations</h3>
              {result.warnings.length > 0 ? (
                <ul className="warnings">
                  {result.warnings.map((warning, index) => (
                    <li key={index}>{warning}</li>
                  ))}
                </ul>
              ) : null}
              <ul className="recommendations">
                {result.recommendations.map((recommendation, index) => (
                  <li key={index}>{recommendation}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
