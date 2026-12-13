import Image from 'next/image';
import mascot from '../public/brand/atlas-coach.webp';
import wordmark from '../public/forge/atlasfit.webp';
import styles from './auth/mascot.module.css';
import atlasfitLogo from '../public/brand/atlasfit-logo-horizontal.jpeg';
import zyntLogo from '../public/brand/zynt-nome.png';

export default function AuthShell({ children, showcase }) {
  return (
    <main className="login-page auth-layout">
      <aside className={`auth-showcase ${styles.showcase}`} aria-label="AtlasFit">
        <Image src={mascot} alt="Gorila mascote do AtlasFit com olhar tranquilo e regata preta e dourada" fill priority sizes="(max-width: 760px) 100vw, 58vw" className={`auth-showcase-image ${styles.poster}`} />
        <span className="auth-showcase-vignette" aria-hidden="true" />
        {showcase}
        <img className={styles.mark} src={wordmark.src} alt="" />
      </aside>
      <section className="auth-content">
        <Image className="auth-logo" src={atlasfitLogo} alt="AtlasFit" priority />
        {children}
        <footer className="auth-credit">
          <span>Desenvolvido por</span>
          <a className="auth-credit-brand" href="https://zynt-nexus-kinksist.vercel.app/" target="_blank" rel="noopener noreferrer"><Image src={zyntLogo} alt="Zynt Nexus" width={96} height={45} sizes="96px" /></a>
        </footer>
      </section>
    </main>
  );
}
