/**
 * ============================================================================
 * "Guías de envío" — mini programa dentro de Materiales
 * ============================================================================
 * Lista las 68 guías de la hoja `#de guias` (tab gid=1968138153) con búsqueda,
 * link de Zoom y marcado de recibido. Los datos llegan por el Apps Script
 * (src/lib/guiasEnvio.ts); sin credenciales no se renderiza esta lista y se
 * muestra el enlace directo a la hoja.
 *
 * Vista inicial: PENDIENTES arriba + buscador + interruptor para ver los
 * recibidos. En el mostrador recorrer 68 filas para llegar al pendiente 30 no
 * funciona, y el ordenado por nombre escondería justo lo que hay que hacer.
 *
 * Todo se toca en el mostrador: botones de 44px mínimo, el buscador a 16px
 * (por debajo iOS hace zoom al enfocarse) y el comentario se abre inline en
 * vez de en un modal, que en un mostrador estorba.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, ExternalLink, Link2, MessageSquare, RotateCcw, Search, X } from 'lucide-react';
import {
  cargarGuias,
  guardarComentario,
  hayGasConfigurado,
  HOJA_GUIAS_URL,
  marcarRecibido,
  type GuiaEnvio,
} from '../lib/guiasEnvio';
import { guiaVisibleParaUsuario } from '../lib/guiasPorUsuario';
import { useSupabaseAuth } from '../hooks/useSupabaseAuth';
import { normalizarNombre } from '../lib/racha';

type Aviso = { texto: string; tipo: 'ok' | 'error' } | null;

export default function MaterialesGuias() {
  const [guias, setGuias] = useState<GuiaEnvio[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [verRecibidos, setVerRecibidos] = useState(false);
  const [guardando, setGuardando] = useState<Record<number, boolean>>({});
  const [editando, setEditando] = useState<number | null>(null);
  const [textoComentario, setTextoComentario] = useState('');
  const [aviso, setAviso] = useState<Aviso>(null);
  const [direcciones, setDirecciones] = useState<Record<number, boolean>>({});
  const avisoTimer = useRef<number | null>(null);
  const configurado = hayGasConfigurado();
  const { user } = useSupabaseAuth();
  const userId = user?.id;

  const avisar = useCallback((texto: string, tipo: 'ok' | 'error') => {
    setAviso({ texto, tipo });
    if (avisoTimer.current !== null) window.clearTimeout(avisoTimer.current);
    avisoTimer.current = window.setTimeout(() => setAviso(null), 4000) as unknown as number;
  }, []);

  useEffect(() => () => {
    if (avisoTimer.current !== null) window.clearTimeout(avisoTimer.current);
  }, []);

  const cargar = useCallback(async () => {
    if (!configurado) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      setGuias(await cargarGuias());
    } catch (e: any) {
      setError(e?.message || 'No se pudo leer la hoja de guías.');
    } finally {
      setLoading(false);
    }
  }, [configurado]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  /** Normaliza igual que el resto del portal: sin tildes, minúsculas. */
  const coincide = useCallback((g: GuiaEnvio, q: string): boolean => {
    if (!q) return true;
    // También se busca por el numero de fila: quien tiene la hoja abierta al
    // lado copia el numero, no el nombre.
    const hay = normalizarNombre(`${g.nombre} ${g.guia} ${g.celular} ${g.cedula} ${g.fila}`);
    return hay.includes(q);
  }, []);

  const visibles = useMemo(() => {
    const q = normalizarNombre(busqueda.trim());
    const filtradas = guias
      .filter((g) => guiaVisibleParaUsuario(g.reclutador, userId))
      .filter((g) => verRecibidos || !g.recibido)
      .filter((g) => coincide(g, q));
    // Pendientes primero; dentro de cada grupo, alfabético es.
    return filtradas.sort((a, b) => {
      if (a.recibido !== b.recibido) return a.recibido ? 1 : -1;
      return a.nombre.localeCompare(b.nombre, 'es');
    });
  }, [guias, busqueda, coincide, userId, verRecibidos]);

  const guiasVisibles = guias.filter((g) => guiaVisibleParaUsuario(g.reclutador, userId));
  const pendientes = guiasVisibles.filter((g) => !g.recibido).length;
  const total = guiasVisibles.length;

  /**
   * Optimista CON REVERSIÓN: al marcar en el mostrador la app no puede quedarse
   * esperando red. Si el GAS falla, la fila vuelve a su estado real y se avisa.
   */
  const toggleRecibido = async (g: GuiaEnvio) => {
    if (guardando[g.fila]) return;
    const previo = g.recibido;
    setGuardando((s) => ({ ...s, [g.fila]: true }));
    setGuias((lista) =>
      lista.map((x) => (x.fila === g.fila ? { ...x, recibido: !previo } : x))
    );
    try {
      const fila = await marcarRecibido(g.fila, !previo);
      setGuias((lista) => lista.map((x) => (x.fila === g.fila ? fila : x)));
      avisar(previo ? `Marcada como pendiente: ${g.nombre}` : `Recibido: ${g.nombre}`, 'ok');
    } catch (e: any) {
      setGuias((lista) => lista.map((x) => (x.fila === g.fila ? { ...x, recibido: previo } : x)));
      avisar(`No se pudo guardar: ${e?.message || 'error de red'}. Se volvió al estado anterior.`, 'error');
    } finally {
      setGuardando((s) => {
        const next = { ...s };
        delete next[g.fila];
        return next;
      });
    }
  };

  const abrirComentario = (g: GuiaEnvio) => {
    setEditando(editando === g.fila ? null : g.fila);
    setTextoComentario(g.comentario);
  };

  const guardarComentarioInline = async (g: GuiaEnvio) => {
    if (guardando[g.fila]) return;
    const previo = g.comentario;
    const texto = textoComentario;
    setGuardando((s) => ({ ...s, [g.fila]: true }));
    setGuias((lista) => lista.map((x) => (x.fila === g.fila ? { ...x, comentario: texto } : x)));
    try {
      const fila = await guardarComentario(g.fila, texto);
      setGuias((lista) => lista.map((x) => (x.fila === g.fila ? fila : x)));
      setEditando(null);
      avisar(`Comentario guardado: ${g.nombre}`, 'ok');
    } catch (e: any) {
      setGuias((lista) => lista.map((x) => (x.fila === g.fila ? { ...x, comentario: previo } : x)));
      avisar(`No se pudo guardar el comentario: ${e?.message || 'error de red'}.`, 'error');
    } finally {
      setGuardando((s) => {
        const next = { ...s };
        delete next[g.fila];
        return next;
      });
    }
  };

  if (!configurado) {
    // Degradar a "mira la hoja" es mejor que una lista vacía, que parece un bug.
    return (
      <section className="guias guias--sin-config">
        <div className="guias-head">
          <span className="guias-head-badge">
            <Link2 className="w-6 h-6" />
          </span>
          <div>
            <h3 className="guias-title">Guías de envío</h3>
            <p className="guias-sub">
              El listado automático no está configurado en este despliegue. La hoja se puede abrir
              igual.
            </p>
          </div>
        </div>
        <a className="guias-fallback" href={HOJA_GUIAS_URL} target="_blank" rel="noopener noreferrer">
          <ExternalLink className="w-4 h-4" />
          Abrir la hoja de guías
        </a>
      </section>
    );
  }

  return (
    <section className="guias">
      <div className="guias-head">
        <span className="guias-head-badge">
          <Link2 className="w-6 h-6" />
        </span>
        <div>
          <h3 className="guias-title">Guías de envío</h3>
          <p className="guias-sub">
            Marca cada guía cuando el cliente la recibe. La lista se guarda en la hoja.
          </p>
        </div>
      </div>

      <div className="guias-toolbar">
        <div className="guias-search">
          <Search className="guias-search-ic" aria-hidden="true" />
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre, guía o cédula"
            aria-label="Buscar guía"
            // 16px: por debajo, iOS hace zoom al enfocar y la página salta.
            style={{ fontSize: 16 }}
          />
          {busqueda && (
            <button
              type="button"
              className="guias-search-clear"
              onClick={() => setBusqueda('')}
              aria-label="Limpiar búsqueda"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          className={`toggle ${verRecibidos ? 'on' : 'off'}`}
          onClick={() => setVerRecibidos((v) => !v)}
          aria-pressed={verRecibidos}
          disabled={loading}
        >
          <span className="dot" />
          {verRecibidos ? 'Ocultar recibidos' : `Mostrar los recibidos (${total - pendientes})`}
        </button>
      </div>

      {aviso && (
        <p className={`guias-aviso ${aviso.tipo}`} role="status" aria-live="polite">
          {aviso.tipo === 'error' && <AlertCircle className="w-4 h-4" aria-hidden="true" />}
          {aviso.texto}
        </p>
      )}

      {error && (
        <div className="guias-error">
          <p>{error}</p>
          <button type="button" className="guias-retry" onClick={cargar}>
            <RotateCcw className="w-4 h-4" />
            Reintentar
          </button>
        </div>
      )}

      {!error && loading && <p className="guias-vacio">Cargando guías…</p>}

      {!error && !loading && visibles.length === 0 && (
        <p className="guias-vacio">
          {guias.length === 0
            ? 'La hoja no tiene guías cargadas todavía.'
            : guiasVisibles.length === 0
              ? 'No tienes guías asignadas.'
              : !verRecibidos && pendientes === 0
                ? 'Todas tus guías ya están recibidas. Activa "Mostrar los recibidos" para verlas.'
                : busqueda
                  ? 'Ninguna guía coincide con la búsqueda.'
                  : 'No hay guías pendientes.'}
        </p>
      )}

      {!error && !loading && visibles.length > 0 && (
        <>
          <p className="guias-count">
            {visibles.length} de {total} · {pendientes} pendientes
          </p>
          <ul className="guias-list">
            {visibles.map((g) => (
              <li key={g.fila} className={`guiacard ${g.recibido ? 'done' : ''}`}>
                <div className="guiacard-top">
                  <b className="guiacard-name">{g.nombre || 'Sin nombre'}</b>
                  <span className="guiacard-guia">{g.guia || 'Sin guía'}</span>
                </div>

                <dl className="guiacard-meta">
                  {g.oficina && (
                    <div>
                      <dt>Oficina</dt>
                      <dd>{g.oficina}</dd>
                    </div>
                  )}
                  {g.celular && (
                    <div>
                      <dt>Celular</dt>
                      <dd>{g.celular}</dd>
                    </div>
                  )}
                  {g.reclutador && (
                    <div>
                      <dt>Reclutador</dt>
                      <dd>{g.reclutador}</dd>
                    </div>
                  )}
                </dl>

                {/* La dirección no bloquea la acción principal: va colapsada. */}
                <button
                  type="button"
                  className="guiacard-dir"
                  onClick={() => setDirecciones((s) => ({ ...s, [g.fila]: !s[g.fila] }))}
                  aria-expanded={Boolean(direcciones[g.fila])}
                  disabled={!g.celular}
                >
                  {g.celular ? (direcciones[g.fila] ? 'Ocultar datos' : 'Ver datos') : 'Sin datos'}
                </button>

                <div className="guiacard-actions">
                  {(() => {
                    const guia = (g.guia || '').trim();
                    const zoomUrl = guia
                      ? `https://zoom.red/tracking-de-envios-personas/?nro-guia=${encodeURIComponent(guia)}`
                      : (g.linkZoom || '');
                    return guia ? (
                      <a
                        className="btn-mat-primary guiacard-zoom"
                        href={zoomUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink className="w-4 h-4" />
                        Abrir Zoom
                      </a>
                    ) : (
                      <span className="guiacard-sinlink">Sin número de guía</span>
                    );
                  })()}

                  <button
                    type="button"
                    className={`guiacard-toggle ${g.recibido ? 'on' : ''}`}
                    onClick={() => toggleRecibido(g)}
                    aria-pressed={g.recibido}
                    disabled={guardando[g.fila]}
                  >
                    <Check className="w-4 h-4" aria-hidden="true" />
                    {g.recibido ? 'Recibido · quitar' : 'Marcar recibido'}
                  </button>

                  <button
                    type="button"
                    className="btn-mat-ghost guiacard-com"
                    onClick={() => abrirComentario(g)}
                    aria-expanded={editando === g.fila}
                  >
                    <MessageSquare className="w-4 h-4" />
                    {g.comentario ? 'Editar comentario' : 'Comentario'}
                  </button>
                </div>

                {editando === g.fila && (
                  <div className="guiacard-editor">
                    <textarea
                      value={textoComentario}
                      onChange={(e) => setTextoComentario(e.target.value)}
                      placeholder="Nota de la entrega (ej: entregado en persona, se quedó con el cliente)"
                      aria-label={`Comentario de ${g.nombre || 'la guía'}`}
                      rows={3}
                      maxLength={1000}
                    />
                    <div className="guiacard-editor-row">
                      <span className="guiacard-counter">{textoComentario.length}/1000</span>
                      <button
                        type="button"
                        className="btn-mat-ghost"
                        onClick={() => setEditando(null)}
                        disabled={guardando[g.fila]}
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        className="btn-mat-primary"
                        onClick={() => guardarComentarioInline(g)}
                        disabled={guardando[g.fila]}
                      >
                        {guardando[g.fila] ? 'Guardando…' : 'Guardar'}
                      </button>
                    </div>
                  </div>
                )}

                {editando !== g.fila && g.comentario && (
                  <p className="guiacard-note">{g.comentario}</p>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}