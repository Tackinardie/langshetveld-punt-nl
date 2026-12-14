import { WACHTWOORD_MIN_LENGTE } from "@langshetveld/shared";

export function App() {
  return (
    <main style={{ fontFamily: "system-ui, sans-serif", padding: 32 }}>
      <h1>langshetveld.nl</h1>
      <p>De beheermodule is in aanbouw.</p>
      <p style={{ color: "#666" }}>Wachtwoorden: minimaal {WACHTWOORD_MIN_LENGTE} tekens.</p>
    </main>
  );
}
