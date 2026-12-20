import { AuthModalProvider, AuthTrigger } from '@/components/AuthModal';
import BrandMark from '@/components/BrandMark';

export default function Landing() {
  return (
    <AuthModalProvider>
      <div className="lp">
        <header className="lp-nav">
          <a className="brand" href="/"><BrandMark />EmpiricX</a>
          <AuthTrigger mode="login" className="btn btn-ghost" signedInLabel="Open workspace">Log in</AuthTrigger>
        </header>

        <main className="lp-hero">
          <div>
            <h1>Read twenty papers without opening twenty PDFs.</h1>
            <p className="lp-lede">
              Upload your sources and get methodology, variables, findings and limitations side by side,
              then a synthesis of where the studies agree, conflict and leave gaps.
            </p>
            <div className="lp-cta">
              <AuthTrigger mode="register" className="btn btn-primary" signedInLabel="Open workspace">Start free</AuthTrigger>
              <AuthTrigger mode="login" className="btn btn-ghost" guestOnly>Log in</AuthTrigger>
            </div>
            <p className="lp-note">Works with PDF, Word and text files. Export to Excel, Word, CSV and LaTeX.</p>
          </div>

          <figure className="sample" style={{ margin: 0 }} aria-label="Illustrative example of one extracted paper">
            <figcaption className="sample-cap">What one paper becomes</figcaption>
            <table>
              <tbody>
                <tr><th scope="row">Author &amp; year</th><td>Okafor &amp; Lindqvist (2021)</td></tr>
                <tr><th scope="row">Methodology</th><td>Panel regression, 412 SMEs, 2014 to 2019</td></tr>
                <tr><th scope="row">Independent variable</th><td>Digital adoption index</td></tr>
                <tr><th scope="row">Dependent variable</th><td>Revenue growth</td></tr>
                <tr><th scope="row">Key finding</th><td>Adoption raises growth; the effect fades for firms under 10 staff</td></tr>
                <tr><th scope="row">Limitation</th><td>Adoption scores were self-reported</td></tr>
              </tbody>
            </table>
            <div className="sample-foot">Illustrative example, not a real study.</div>
          </figure>
        </main>
      </div>
    </AuthModalProvider>
  );
}
