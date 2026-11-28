// Pollar's Google sign-in returns here in its popup; the opener polls Pollar for the result, so this page
// only has to exist and tell the user they can close it.
export default function PollarCallback() {
  return (
    <section className="wrap section loader">
      <h1>Signed in</h1>
      <p className="lede">You can close this window and go back to Siope.</p>
    </section>
  );
}
