import { GateForm } from "./GateForm";

export const metadata = { title: "Enter · Table Games Arena" };

export default function GatePage() {
  return (
    <section className="stack" style={{ maxWidth: 420 }}>
      <h1>Private beta</h1>
      <p className="muted">Enter the shared password to continue.</p>
      <GateForm />
    </section>
  );
}
