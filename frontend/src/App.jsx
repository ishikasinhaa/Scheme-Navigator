import { useState } from 'react'
import './App.css'

const categoryOptions = ['student', 'farmer', 'senior citizen', 'women', 'disabled', 'general']

function formatSchemeName(schemeId) {
  if (!schemeId) return 'Scheme'

  return schemeId
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

function App() {
  const [formData, setFormData] = useState({
    age: '',
    gender: 'female',
    state: '',
    occupation: '',
    incomeRange: 'low',
    categories: [],
  })
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleChange = (event) => {
    const { name, value } = event.target
    setFormData((current) => ({ ...current, [name]: value }))
  }

  const handleCategoryToggle = (value) => {
    setFormData((current) => {
      const categories = current.categories.includes(value)
        ? current.categories.filter((item) => item !== value)
        : [...current.categories, value]

      return { ...current, categories }
    })
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setLoading(true)
    setError('')
    setResults([])

    try {
      const payload = {
        age: Number(formData.age),
        gender: formData.gender,
        state: formData.state,
        occupation: formData.occupation,
        incomeRange: formData.incomeRange,
        category: formData.categories.length > 0 ? formData.categories.join(', ') : 'general',
      }

      const response = await fetch('http://localhost:5000/api/match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`)
      }

      const data = await response.json()
      setResults(Array.isArray(data) ? data : [])
    } catch (err) {
      setError(err.message || 'Unable to fetch scheme matches right now.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="app-shell">
      <section className="hero-panel">
        <div className="hero-copy">
          <p className="eyebrow">Government scheme matcher</p>
          <h1>Find the most relevant benefits for your profile.</h1>
          <p>
            Share a few details and get a ranked list of schemes that may fit your situation.
          </p>
        </div>

        <form className="matcher-form" onSubmit={handleSubmit}>
          <div className="field-grid">
            <label className="field">
              <span>Age</span>
              <input
                type="number"
                name="age"
                min="1"
                value={formData.age}
                onChange={handleChange}
                placeholder="Enter age"
                required
              />
            </label>

            <label className="field">
              <span>Gender</span>
              <select name="gender" value={formData.gender} onChange={handleChange}>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </label>

            <label className="field">
              <span>State</span>
              <input
                type="text"
                name="state"
                value={formData.state}
                onChange={handleChange}
                placeholder="e.g. Karnataka"
                required
              />
            </label>

            <label className="field">
              <span>Occupation</span>
              <input
                type="text"
                name="occupation"
                value={formData.occupation}
                onChange={handleChange}
                placeholder="e.g. Student"
                required
              />
            </label>

            <label className="field">
              <span>Income Range</span>
              <select name="incomeRange" value={formData.incomeRange} onChange={handleChange}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </label>
          </div>

          <div className="checkbox-group">
            <span className="checkbox-label">Category</span>
            <div className="checkbox-options">
              {categoryOptions.map((option) => (
                <label key={option} className="checkbox-chip">
                  <input
                    type="checkbox"
                    checked={formData.categories.includes(option)}
                    onChange={() => handleCategoryToggle(option)}
                  />
                  <span>{option}</span>
                </label>
              ))}
            </div>
          </div>

          <button type="submit" className="submit-btn" disabled={loading}>
            {loading ? 'Matching…' : 'Find matching schemes'}
          </button>
        </form>
      </section>

      <section className="results-panel">
        {loading && <div className="status-card loading">Searching for schemes…</div>}
        {error && <div className="status-card error">{error}</div>}

        {!loading && !error && results.length === 0 && (
          <div className="status-card empty">
            Your top matches will appear here after you submit the form.
          </div>
        )}

        {!loading && results.length > 0 && (
          <div className="results-grid">
            {results.map((scheme) => (
              <article key={scheme.schemeId} className="scheme-card">
                <div className="card-top">
                  <h3>{formatSchemeName(scheme.schemeId)}</h3>
                  <span className="confidence-pill">
                    {Math.round((scheme.matchConfidence || 0) * 100)}%
                  </span>
                </div>
                <p className="card-explanation">{scheme.explanation}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

export default App
