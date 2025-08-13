import React, { useEffect, useMemo, useState } from "react";
import { db } from "./firebase";
import {
  addDoc, collection, deleteDoc, doc, onSnapshot, runTransaction,
  serverTimestamp, updateDoc
} from "firebase/firestore";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
  ResponsiveContainer, Legend, Cell
} from "recharts";

const TECNICOS   = ["Joyce", "Esther", "Maira", "Fabiano"];
const TIPOLOGIAS = ["Email", "Teams", "Telefone", "Presencial"];
const ESTADOS    = ["Pendente", "Resolvido"];

// paleta neon por técnico
const TECH_COLORS = {
  Joyce:   "#00E5FF",
  Esther:  "#A78BFA",
  Maira:   "#00FFA3",
  Fabiano: "#FFD166",
};
// paleta para “por ano”
const YEAR_COLORS = ["#00E5FF", "#7CFFB2", "#FDE047", "#A78BFA", "#FFA7C4", "#7DF9FF"];

function formatMes(iso) {
  if (!iso) return "";
  const d  = new Date(iso);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${d.getFullYear()}-${mm}`;
}
function yearFromISO(iso) {
  if (!iso) return "";
  return String(new Date(iso).getFullYear());
}

// contador sequencial (atômico)
async function getNextSequence(key) {
  const ref = doc(db, "counters", key);
  const next = await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const val = snap.exists() ? (snap.data().value || 0) + 1 : 1;
    tx.set(ref, { value: val }, { merge: true });
    return val;
  });
  return next;
}

export default function Tickets() {
  const [tickets, setTickets] = useState([]);
  const [busca, setBusca] = useState("");
  const [editId, setEditId] = useState(null);

  const [form, setForm] = useState({
    numero: 0,
    data: "",
    assunto: "",
    emissor: "",
    tipologia: "",
    tecnico: "",
    estado: "Pendente",
  });

  // realtime
  useEffect(() => {
    const unsub = onSnapshot(collection(db, "tickets"), (snap) => {
      const arr = snap.docs.map((d) => ({ docId: d.id, ...d.data() }));
      arr.sort((a, b) => (b.data || "").localeCompare(a.data || ""));
      setTickets(arr);
    });
    return unsub;
  }, []);

  const limpar = () => {
    setEditId(null);
    setForm({
      numero: 0, data: "", assunto: "", emissor: "",
      tipologia: "", tecnico: "", estado: "Pendente",
    });
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!form.data || !form.assunto || !form.tipologia || !form.tecnico) return;

    if (editId) {
      await updateDoc(doc(db, "tickets", editId), {
        ...form,
        mes: formatMes(form.data),
        ano: yearFromISO(form.data),
      });
      limpar();
      return;
    }

    const numero = await getNextSequence("tickets");
    await addDoc(collection(db, "tickets"), {
      ...form,
      numero,
      mes: formatMes(form.data),
      ano: yearFromISO(form.data),
      createdAt: serverTimestamp(),
    });
    limpar();
  };

  const editar = (t) => {
    setEditId(t.docId);
    setForm({
      numero: t.numero || 0,
      data: t.data || "",
      assunto: t.assunto || "",
      emissor: t.emissor || "",
      tipologia: t.tipologia || "",
      tecnico: t.tecnico || "",
      estado: t.estado || "Pendente",
    });
  };

  const apagar = async (docId) => {
    if (!window.confirm("Apagar este ticket?")) return;
    await deleteDoc(doc(db, "tickets", docId));
    if (editId === docId) limpar();
  };

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return tickets;
    return tickets.filter((t) =>
      String(t.numero).includes(q) ||
      (t.data || "").includes(q) ||
      (t.assunto || "").toLowerCase().includes(q) ||
      (t.emissor || "").toLowerCase().includes(q) ||
      (t.tipologia || "").toLowerCase().includes(q) ||
      (t.tecnico || "").toLowerCase().includes(q) ||
      (t.estado || "").toLowerCase().includes(q)
    );
  }, [tickets, busca]);

  // gráficos
  const porMes = useMemo(() => {
    const map = new Map();
    tickets.forEach((t) => {
      const k = t.mes || formatMes(t.data);
      if (!k) return;
      map.set(k, (map.get(k) || 0) + 1);
    });
    return Array.from(map, ([mes, total]) => ({ mes, total }))
      .sort((a, b) => a.mes.localeCompare(b.mes));
  }, [tickets]);

  const porTecnico = useMemo(() => {
    const map = new Map();
    tickets.forEach((t) => map.set(t.tecnico, (map.get(t.tecnico) || 0) + 1));
    return TECNICOS.map((nome) => ({ tecnico: nome, total: map.get(nome) || 0 }));
  }, [tickets]);

  const porAno = useMemo(() => {
    const map = new Map();
    tickets.forEach((t) => {
      const y = t.ano || yearFromISO(t.data);
      if (!y) return;
      map.set(y, (map.get(y) || 0) + 1);
    });
    return Array.from(map, ([ano, total]) => ({ ano, total }))
      .sort((a, b) => a.ano.localeCompare(b.ano));
  }, [tickets]);

  const exportarCSV = () => {
    const header = ["Número","Data","Assunto","Emissor","Tipologia","Técnico","Estado"].join(";");
    const rows = tickets.map((t) =>
      [
        t.numero, t.data,
        `"${(t.assunto || "").replaceAll('"', '""')}"`,
        `"${(t.emissor || "").replaceAll('"', '""')}"`,
        t.tipologia || "", t.tecnico || "", t.estado || "",
      ].join(";")
    );
    const csv = [header, ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "tickets.csv"; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="tk-wrap">
      <div className="tk-container">
        <header className="tk-head">
          <div>
            <h1 className="tk-title">Gestão de Tickets • GSI</h1>
            <p className="tk-sub">Registo rápido + indicadores (Firestore)</p>
          </div>
          <div className="tk-actions">
            <button className="btn ghost" onClick={exportarCSV}>Exportar CSV</button>
          </div>
        </header>

        {/* Formulário */}
        <section className="tk-card">
          <h2 className="sec-title">{editId ? "Editar ticket" : "Novo ticket"}</h2>
          <form className="tk-form" onSubmit={onSubmit}>
            <div className="grid">
              <div className="field">
                <label>Data</label>
                <input
                  type="date"
                  value={form.data}
                  onChange={(e) => setForm((f) => ({ ...f, data: e.target.value }))}
                  required
                />
              </div>

              <div className="field">
                <label>Tipologia</label>
                <select
                  value={form.tipologia}
                  onChange={(e) => setForm((f) => ({ ...f, tipologia: e.target.value }))}
                  required
                >
                  <option value="">Selecionar…</option>
                  {TIPOLOGIAS.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label>Técnico</label>
                <select
                  value={form.tecnico}
                  onChange={(e) => setForm((f) => ({ ...f, tecnico: e.target.value }))}
                  required
                >
                  <option value="">Selecionar…</option>
                  {TECNICOS.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label>Estado</label>
                <select
                  value={form.estado}
                  onChange={(e) => setForm((f) => ({ ...f, estado: e.target.value }))}
                >
                  {ESTADOS.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label>Emissor</label>
                <input
                  type="text"
                  value={form.emissor}
                  onChange={(e) => setForm((f) => ({ ...f, emissor: e.target.value }))}
                  placeholder="Nome de quem reportou"
                />
              </div>

              <div className="field col-2">
                <label>Assunto</label>
                <input
                  type="text"
                  value={form.assunto}
                  onChange={(e) => setForm((f) => ({ ...f, assunto: e.target.value }))}
                  placeholder="Ex.: Acesso SmartEM – sem curso"
                  required
                />
              </div>
            </div>

            <div className="form-actions">
              <button className="btn primary" type="submit">
                {editId ? "Guardar alterações" : "Guardar ticket"}
              </button>
              <button className="btn" type="button" onClick={limpar}>Limpar</button>
            </div>
          </form>
        </section>

        {/* Lista */}
        <section className="tk-card">
          <div className="list-head">
            <h2 className="sec-title">Registos ({filtrados.length})</h2>
            <input
              className="search"
              placeholder="Pesquisar por número, data, assunto, emissor, tipologia, técnico ou estado"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
          </div>

          <div className="table">
            <div className="t-head">
              <div>Nº</div><div>Data</div><div>Assunto</div><div>Emissor</div>
              <div>Tipologia</div><div>Técnico</div><div>Estado</div><div>Ações</div>
            </div>

            {/* corpo rolável */}
            <div className="t-body">
              {filtrados.map((t) => (
                <div key={t.docId} className="t-row">
                  <div>{t.numero}</div>
                  <div>{t.data}</div>
                  <div title={t.assunto} className="assunto-cell">{t.assunto}</div>
                  <div>{t.emissor}</div>
                  <div>{t.tipologia}</div>
                  <div>{t.tecnico}</div>
                  <div>
                    <span className={`badge ${t.estado === "Resolvido" ? "ok" : "warn"}`}>{t.estado}</span>
                  </div>
                  <div className="row-actions">
                    <button className="small" onClick={() => editar(t)}>Editar</button>
                    <button className="small danger" onClick={() => apagar(t.docId)}>Apagar</button>
                  </div>
                </div>
              ))}
              {filtrados.length === 0 && <div className="empty">Sem registos.</div>}
            </div>
          </div>
        </section>

        {/* Gráficos */}
        <section className="tk-grid-2">
          <div className="tk-card">
            <h2 className="sec-title">Total de tickets por mês</h2>
            <div className="chart-box">
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={porMes}>
                  <CartesianGrid strokeOpacity={0.2} vertical={false} />
                  <XAxis dataKey="mes" />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="total" name="Tickets" fill="#00E5FF" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="tk-card">
            <h2 className="sec-title">Total de tickets por técnico</h2>
            <div className="chart-box">
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={porTecnico}>
                  <CartesianGrid strokeOpacity={0.2} vertical={false} />
                  <XAxis dataKey="tecnico" />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="total" name="Tickets">
                    {porTecnico.map((d) => (
                      <Cell key={d.tecnico} fill={TECH_COLORS[d.tecnico] || "#00E5FF"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>

        {/* Total por ano */}
        <section className="tk-card">
          <h2 className="sec-title">Total de tickets por ano</h2>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={porAno}>
                <CartesianGrid strokeOpacity={0.2} vertical={false} />
                <XAxis dataKey="ano" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Legend />
                <Bar dataKey="total" name="Tickets">
                  {porAno.map((d, i) => (
                    <Cell key={d.ano} fill={YEAR_COLORS[i % YEAR_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </main>
  );
}
