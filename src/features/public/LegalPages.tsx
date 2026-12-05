import { Link } from 'react-router-dom';
import { site } from '@/content/site';
import { PageHero, Section } from './components/Section';

const entity = site.legal.entityName ?? site.brand;

// NOTE FOR THE CLIENT: these policies are a professional baseline written for
// this platform's actual data processing. Have them reviewed by legal counsel
// for your jurisdiction before launch, and complete src/content/site.ts.

export function PrivacyPage() {
  return (
    <>
      <PageHero eyebrow="Legal" title="Privacy Policy" description={`Effective ${site.legal.effectiveDate}`} />
      <Section>
        <article className="prose-medical mx-auto max-w-3xl">
          <p>This Privacy Policy explains how {entity} (“we”, “us”) collects, uses and protects personal information when you use the Focus Brain website and learning platform (the “Platform”).</p>
          <h2>Information we collect</h2>
          <ul>
            <li><strong>Account information</strong> — your name, e-mail address and, if you choose to provide them, your phone number, institution, training level and target examination.</li>
            <li><strong>Learning records</strong> — the questions you answer, the options you select, whether they were correct, bookmarks, mock examination attempts, answers and scores.</li>
            <li><strong>Contact messages</strong> — the details you submit through the contact form.</li>
            <li><strong>Technical information</strong> — information required to keep you signed in securely and to operate the service, such as session tokens and the time of your last activity.</li>
          </ul>
          <h2>How we use information</h2>
          <ul>
            <li>To provide the Platform, including practice, examinations, progress tracking and analytics.</li>
            <li>To authenticate you and protect your account.</li>
            <li>To respond to enquiries you send us.</li>
            <li>To maintain, secure and improve the Platform, including aggregated, de-identified analysis of question performance.</li>
          </ul>
          <h2>Who can see your information</h2>
          <p>Your learning records are private to your account. Authorised Focus Brain administrators can view student profiles and performance to provide support and manage the service. Access controls are enforced by our database, not only by the user interface.</p>
          <p>We use Supabase to host our database and authentication services. We do not sell your personal information.</p>
          <h2>Data retention</h2>
          <p>We keep your account and learning records for as long as your account is active. You may ask us to delete your account; we will delete or anonymise your personal information unless we are required to retain it by law.</p>
          <h2>Your rights</h2>
          <p>Depending on where you live, you may have the right to access, correct, export or delete your personal information, and to object to certain processing. You can update your profile details from your account at any time. For other requests, please <Link to="/contact">contact us</Link>.</p>
          <h2>Security</h2>
          <p>We use encrypted connections, row-level access controls and role-based permissions to protect your information. No system is perfectly secure; please use a strong, unique password and keep it confidential.</p>
          <h2>Changes to this policy</h2>
          <p>We may update this policy from time to time. Material changes will be announced on the Platform. The effective date at the top of this page shows when it was last revised.</p>
          <h2>Contact</h2>
          <p>Questions about this policy can be sent through our <Link to="/contact">contact page</Link>{site.contact.email ? <> or to <a href={`mailto:${site.contact.email}`}>{site.contact.email}</a></> : null}.</p>
        </article>
      </Section>
    </>
  );
}

export function TermsPage() {
  return (
    <>
      <PageHero eyebrow="Legal" title="Terms and Conditions" description={`Effective ${site.legal.effectiveDate}`} />
      <Section>
        <article className="prose-medical mx-auto max-w-3xl">
          <p>These Terms and Conditions govern your use of the Focus Brain website and learning platform (the “Platform”) provided by {entity}. By creating an account or using the Platform you agree to these terms.</p>
          <h2>1. Educational purpose</h2>
          <p>The Platform provides educational material to support examination preparation. It is not a substitute for professional medical training, clinical judgement or official examination guidance, and must not be used to make decisions about patient care.</p>
          <h2>2. Accounts</h2>
          <ul>
            <li>You must provide accurate information and keep your login credentials confidential.</li>
            <li>Accounts are personal and may not be shared or transferred.</li>
            <li>You are responsible for activity carried out through your account.</li>
          </ul>
          <h2>3. Acceptable use</h2>
          <ul>
            <li>Do not copy, scrape, redistribute, resell or publish questions, explanations or other Platform content.</li>
            <li>Do not attempt to access other users’ data, interfere with the Platform’s security, or circumvent examination rules or timing.</li>
            <li>Do not use automated tools to access the Platform.</li>
          </ul>
          <h2>4. Intellectual property</h2>
          <p>All content on the Platform, including questions, explanations, text, graphics and software, is owned by or licensed to {entity} and is protected by intellectual property laws. You receive a limited, personal, non-transferable licence to use it for your own study.</p>
          <h2>5. Examinations and results</h2>
          <p>Mock examination scores are calculated by the Platform for self-assessment only. They do not predict or guarantee performance in any official examination.</p>
          <h2>6. Suspension and termination</h2>
          <p>We may suspend or terminate access for breach of these terms or to protect the Platform and its users. You may stop using the Platform and request deletion of your account at any time.</p>
          <h2>7. Availability and changes</h2>
          <p>We aim to keep the Platform available and accurate but do not guarantee uninterrupted service or that all content is free of errors. We may modify features and content, and may update these terms with notice on the Platform.</p>
          <h2>8. Limitation of liability</h2>
          <p>To the fullest extent permitted by law, {entity} is not liable for indirect or consequential losses arising from use of the Platform, including examination outcomes.</p>
          <h2>9. Governing law</h2>
          <p>{site.legal.jurisdiction ? `These terms are governed by the laws of ${site.legal.jurisdiction}.` : 'These terms are governed by the laws of the jurisdiction in which the Platform operator is established.'}</p>
          <h2>10. Contact</h2>
          <p>Questions about these terms can be sent through our <Link to="/contact">contact page</Link>.</p>
        </article>
      </Section>
    </>
  );
}
