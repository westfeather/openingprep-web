import LegalLayout from './LegalLayout'
import { ADS_ENABLED, CONTACT_EMAIL, HOSTING_PROVIDER, OPERATOR_NAME, PRIVACY_LAST_UPDATED, SITE_NAME } from '../config'

// Plain-language privacy statement that matches what the site actually does.
// Update it whenever that changes (ads, analytics, accounts…).
export default function Privacy() {
  return (
    <LegalLayout title="Privacy statement">
      <p className="muted">Last updated: {PRIVACY_LAST_UPDATED}</p>

      <p>
        {SITE_NAME} helps chess players prepare for an opponent. We collect as little as possible: no accounts, no
        cookies, no tracking across sites, only anonymous visitor statistics. This page explains exactly what happens with your data.
      </p>

      <h2>Who is responsible</h2>
      <p>
        {SITE_NAME} is run by {OPERATOR_NAME}. Questions or requests about your data:{' '}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>

      <h2>What happens when you use the site</h2>
      <h3>Looking up a player</h3>
      <p>
        When you load a player's games, your browser asks Lichess or Chess.com directly for that player's public games.
        Those sites then see your IP address, as with any visit; their own privacy policies apply
        (<a href="https://lichess.org/privacy" target="_blank" rel="noreferrer">Lichess</a>,{' '}
        <a href="https://www.chess.com/legal/privacy" target="_blank" rel="noreferrer">Chess.com</a>).
        If your browser can't reach them, our server fetches the games for you. In that case the username and the
        games pass through our server and are kept in its memory for at most 15 minutes, so a second lookup is fast.
        They are never written to disk.
      </p>

      <h3>Finding an account by name</h3>
      <p>
        When you use “Find account”, the name, country and rating you type are sent to our server. To find matching
        accounts, our server looks up that name on Lichess, Chess.com and the FIDE rating list (through Lichess), and
        can search the web for it with <a href="https://tavily.com" target="_blank" rel="noreferrer">Tavily</a>, a
        search service based in the United States, which then receives the name you searched for. We only use
        publicly visible information, show it to you and don't store the searches or the results. To prevent abuse,
        your IP address is kept in our server's memory for at most an hour to count how often you search.
      </p>

      <h3>Masters database</h3>
      <p>
        To show what strong players play, the positions on your board are sent to our server. These lookups are
        not stored and not linked to you.
      </p>

      <h3>Your repertoires</h3>
      <p>
        Repertoires you add are stored only in your own browser (local storage) and are never uploaded to us. When you
        import a Lichess study, your browser downloads it from Lichess. You can remove repertoires under
        “Manage”, or by clearing your browser's site data.
      </p>

      <h3>Chess engine</h3>
      <p>Stockfish runs entirely in your own browser. Positions you analyse don't leave your device.</p>

      <h3>Server logs</h3>
      <p>
        To deliver the site, our server necessarily processes your IP address while it handles each request. We do not
        keep access logs with IP addresses. Error messages from the server may be kept for a short time to fix
        problems; they don't contain IP addresses.
      </p>

      <h3>Visitor statistics</h3>
      <p>
        To see how many people use the site and which features they use, we count visits and a few actions (for
        example: which site and time controls were chosen, or that the engine was switched on) with{' '}
        <a href="https://umami.is" target="_blank" rel="noreferrer">Umami</a>, which runs on our own server. It uses no
        cookies and stores nothing in your browser. Your IP address is used only for a moment to work out your country
        and is not stored; visits can't be linked to you or followed across other websites. We never record usernames
        you look up. The statistics are only for us and are not shared with anyone.
      </p>

      <h2>Cookies</h2>
      {ADS_ENABLED ? (
        <p>
          We show advertisements from Google AdSense. Google and its partners may use cookies or similar technology to
          show ads and measure them, but only after you give permission in the consent banner. You can change your
          choice at any time via “Privacy settings” at the top of the page. See{' '}
          <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noreferrer">
            how Google uses information from sites that use its services
          </a>.
        </p>
      ) : (
        <p>
          The site doesn't use cookies, and nothing is stored in your browser except your own repertoires (see above),
          which the site needs to work. If we add advertisements later, we will update this statement and ask for
          your permission first.
        </p>
      )}

      <h2>Hosting</h2>
      <p>
        The site runs on a server of {HOSTING_PROVIDER}, which processes data only on our behalf. Data is not
        transferred outside the European Union by us, except the names sent to Tavily for a web search (see above).
      </p>

      <h2>Legal basis</h2>
      <p>
        Processing your IP address and lookups is necessary to provide the service you ask for, and is based on our
        legitimate interest in running the site securely and improving it with anonymous statistics (Article 6(1)(f) GDPR).
        {ADS_ENABLED && ' Advertising cookies are only used with your consent (Article 6(1)(a) GDPR).'}
      </p>

      <h2>Your rights</h2>
      <p>
        You have the right to access, correct or delete your personal data, to restrict or object to its processing,
        and to data portability. Because we store almost nothing, there is usually nothing to hand over or delete, but
        you can always e-mail us. If you think we handle your data wrongly, you can file a complaint with the data
        protection authority in your country.
      </p>

      <h2>Links to other sites</h2>
      <p>
        The site links to other sites, such as Lichess, Chess.com and Ko-fi. Their own privacy policies apply
        there.
      </p>

      <h2>Changes</h2>
      <p>If what we do with data changes, we update this page and the date at the top.</p>
    </LegalLayout>
  )
}
