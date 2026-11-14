export default function App() {
  return (
    <div className="shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="ATLAS home">
          <span className="mark" aria-hidden="true">
            A
          </span>{' '}
          ATLAS
        </a>
        <span className="version">DEVELOPMENT / 0.1.0</span>
      </header>
      <main>
        <p className="eyebrow">GLOBAL INTELLIGENCE PLATFORM</p>
        <h1>
          A foundation for
          <br />
          <span>global perspective.</span>
        </h1>
        <p className="intro">
          ATLAS is running. The project foundation is ready for the next stage
          of development.
        </p>
        <section className="status" aria-labelledby="status-title">
          <span className="indicator" aria-hidden="true" />
          <div>
            <h2 id="status-title">Frontend running</h2>
            <p>React · TypeScript · Vite</p>
          </div>
          <span className="step">STEP 01</span>
        </section>
        <p className="scope">
          Foundation only. Live data, mapping and investigations are not
          enabled.
        </p>
      </main>
      <footer>
        <span>ATLAS / PROJECT FOUNDATION</span>
        <span>LOCAL DEVELOPMENT</span>
      </footer>
    </div>
  )
}
