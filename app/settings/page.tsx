import { config } from "@/lib/config";
import { ensureSchema } from "@/lib/db";
import { extraRecipients, extraSenders, getKarthik, MAX_AUTH, MAX_EXTRA } from "@/lib/recipients";
import { act } from "./actions";

export const dynamic = "force-dynamic";

export default async function Settings({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  let extras: string[] = [];
  let senders: string[] = [];
  let karthik = config.karthikEmail;
  let err = "";
  try {
    await ensureSchema();
    extras = await extraRecipients();
    senders = await extraSenders();
    karthik = await getKarthik();
  } catch (e) {
    err = (e as Error).message;
  }
  return (
    <>
      <h1>Email settings</h1>
      <p className="sub">
        Who gets the evening report, a report whenever you ask, and a mail check on demand. The scheduled report still goes out every trading day in the 90 minutes before the US open. Incoming mail is read as soon as it arrives.
      </p>
      {m && <p className="note">{m}</p>}
      {err && <p className="note">Data not available yet: {err}</p>}
      {!config.adminCode && <p className="note">Changing settings is switched off until an ADMIN_CODE is set on the server.</p>}

      <h2>Karthik's email address</h2>
      <div className="card">
        <p style={{ margin: "0 0 8px" }}>Currently: <b>{karthik}</b>{karthik === config.karthikEmail ? " (the address from the brief)" : ` (changed here; the brief's address is ${config.karthikEmail})`}</p>
        <p className="small" style={{ margin: "0 0 10px" }}>This address gets every evening report and is the one that can change the pilot's rules. Changing it moves both from now on. Mail from the old address is then treated like any other sender, so double-check the spelling and make sure the new owner can really receive mail. The graders' emails come from the address in the brief.</p>
        <form action={act} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input type="hidden" name="op" value="set_karthik" />
          <input type="email" name="email" placeholder="new address" required style={{ minWidth: 240 }} />
          <input type="password" name="code" placeholder="access code" required />
          <button>Change Karthik's address</button>
        </form>
        {karthik !== config.karthikEmail && (
          <form action={act} style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
            <input type="hidden" name="op" value="reset_karthik" />
            <input type="password" name="code" placeholder="access code" required />
            <button>Reset to the brief's address</button>
          </form>
        )}
      </div>

      <h2>Report recipients</h2>
      <table>
        <thead><tr><th>Address</th><th>Role</th><th></th></tr></thead>
        <tbody>
          <tr><td>{karthik}</td><td className="small">Karthik: always gets the report, and is the only address that can change the pilot's rules</td><td></td></tr>
          {config.reportCc.filter((e) => e !== karthik).map((e) => (
            <tr key={`cc-${e}`}><td>{e}</td><td className="small">Extra copy, set on the server (REPORT_CC)</td><td></td></tr>
          ))}
          {extras.map((e) => (
            <tr key={e}>
              <td>{e}</td><td className="small">Extra copy (cannot change rules)</td>
              <td>
                <form action={act} style={{ display: "flex", gap: 6 }}>
                  <input type="hidden" name="op" value="remove" /><input type="hidden" name="email" value={e} />
                  <input type="password" name="code" placeholder="access code" required />
                  <button>Remove</button>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Add a recipient ({extras.length}/{MAX_EXTRA})</h2>
      <form action={act} className="card" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input type="hidden" name="op" value="add" />
        <input type="email" name="email" placeholder="name@example.com" required style={{ minWidth: 240 }} />
        <input type="password" name="code" placeholder="access code" required />
        <button>Add</button>
      </form>

      <h2>Who can change the pilot's rules ({senders.length}/{MAX_AUTH} extra)</h2>
      <p className="small">Emails from these addresses are treated as Karthik's: rule changes are applied and questions are answered, with the reply going back to the sender. Anyone else is ignored. Add an address only if you trust whoever controls it, and remove it when the test is over.</p>
      <table>
        <thead><tr><th>Address</th><th>Role</th><th></th></tr></thead>
        <tbody>
          <tr><td>{karthik}</td><td className="small">Karthik</td><td></td></tr>
          {senders.map((e) => (
            <tr key={e}>
              <td>{e}</td><td className="small">Authorised sender</td>
              <td>
                <form action={act} style={{ display: "flex", gap: 6 }}>
                  <input type="hidden" name="op" value="remove_auth" /><input type="hidden" name="email" value={e} />
                  <input type="password" name="code" placeholder="access code" required />
                  <button>Remove</button>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <form action={act} className="card" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
        <input type="hidden" name="op" value="add_auth" />
        <input type="email" name="email" placeholder="examiner@example.com" required style={{ minWidth: 240 }} />
        <input type="password" name="code" placeholder="access code" required />
        <button>Authorise this sender</button>
      </form>

      <h2>Send a report now</h2>
      <form action={act} className="card" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input type="hidden" name="op" value="send" />
        <input type="email" name="email" placeholder="optional: one more address, this time only" style={{ minWidth: 300 }} />
        <input type="password" name="code" placeholder="access code" required />
        <button>Send report to everyone</button>
      </form>
      <p className="small">On-request reports are extra: they never replace the scheduled evening report.</p>

      <h2>Check mail now</h2>
      <form action={act} className="card" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input type="hidden" name="op" value="check" />
        <input type="password" name="code" placeholder="access code" required />
        <button>Read the inbox now</button>
      </form>
      <p className="small">Replies to Karthik's emails go out the moment they are read.</p>
    </>
  );
}
