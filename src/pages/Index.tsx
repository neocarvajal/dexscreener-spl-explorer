import { useState, useRef, useCallback, KeyboardEvent } from 'react';

// ─────────────────────────────────────────────────────────────
// TIPOS
// ─────────────────────────────────────────────────────────────

/** Estructura de un "pair" devuelta por Dexscreener */
interface DexPair {
  chainId: string;
  dexId: string;
  pairAddress: string;
  baseToken: {
    address: string;
    name: string;
    symbol: string;
  };
  quoteToken: {
    address: string;
    name: string;
    symbol: string;
  };
  priceUsd?: string;
  liquidity?: {
    usd?: number;
  };
  priceChange?: {
    h24?: number;
  };
  volume?: {
    h24?: number;
  };
  info?: {
    imageUrl?: string;
  };
  url?: string;
}

export type UIState = 'idle' | 'loading' | 'error' | 'empty' | 'results';

// ─────────────────────────────────────────────────────────────
// HELPERS DE FORMATO
// ─────────────────────────────────────────────────────────────

/** Formatea un número como precio USD con precisión adaptativa */
function formatPrice(raw: string | undefined): string {
  if (!raw) return '—';
  const n = parseFloat(raw);
  if (isNaN(n)) return '—';
  if (n >= 1) return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
  if (n >= 0.01) return `$${n.toFixed(6)}`;
  return `$${n.toExponential(4)}`;
}

/** Formatea liquidez en USD con sufijos K / M / B */
function formatLiquidity(usd: number | undefined): string {
  if (usd === undefined || usd === null) return '-';
  if (usd >= 1_000_000_000) return `$${(usd / 1_000_000_000).toFixed(2)}B`;
  if (usd >= 1_000_000)     return `$${(usd / 1_000_000).toFixed(2)}M`;
  if (usd >= 1_000)         return `$${(usd / 1_000).toFixed(1)}K`;
  return `$${usd.toFixed(2)}`;
}

/** Formatea la variación de precio 24h con signo */
function formatChange(pct: number | undefined): string {
  if (pct === undefined || pct === null) return '-';
  const sign = pct >= 0 ? '+' : '';
  return `${sign}${pct.toFixed(2)}%`;
}

/** Devuelve la clase CSS según si la variación es positiva / negativa */
function changeClass(pct: number | undefined): string {
  if (pct === undefined) return '';
  return pct >= 0 ? 'spl-stat__value--positive' : 'spl-stat__value--negative';
}

/** Acorta una dirección para mostrar en la UI */
function shortAddress(addr: string): string {
  if (addr.length <= 14) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

/** Inicial para el avatar cuando no hay imagen */
function tokenInitial(name: string): string {
  return name.charAt(0).toUpperCase();
}

// -------------------------------------------------------------------------
// CONSTANTES
// -------------------------------------------------------------------------

const DEXSCREENER_BASE = 'https://api.dexscreener.com';
const CHAIN_ID = 'solana';
/** Número máximo de resultados a mostrar (evita grids infinitos) */
const MAX_RESULTS = 12;

// -------------------------------------------------------------------------
// COMPONENTES SECUNDARIOS
// -------------------------------------------------------------------------

/** Skeleton de una sola card mientras carga */
export function SkeletonCard() {
  return (
    <div className="spl-skeleton-card" aria-hidden="true">
      <div className="spl-skeleton-card__head">
        <div className="spl-skeleton spl-skeleton-card__avatar" />
        <div className="spl-skeleton-card__lines">
          <div className="spl-skeleton spl-skeleton-card__line" style={{ width: '65%' }} />
          <div className="spl-skeleton spl-skeleton-card__line" style={{ width: '40%' }} />
        </div>
      </div>
      <div className="spl-skeleton-card__stats">
        <div className="spl-skeleton spl-skeleton-card__stat" />
        <div className="spl-skeleton spl-skeleton-card__stat" />
        <div className="spl-skeleton spl-skeleton-card__stat" />
        <div className="spl-skeleton spl-skeleton-card__stat" />
      </div>
    </div>
  );
}

/** Grid de skeletons durante la carga */
export function SkeletonGrid() {
  return (
    <div className="spl-grid" role="status" aria-label="Cargando resultados...">
      {Array.from({ length: 6 }).map((_, i) => (
        <SkeletonCard key={i} />
      ))}
    </div>
  );
}

// -------------------------------------------------------------------------
// TOKEN CARD
// -------------------------------------------------------------------------

interface TokenCardProps {
  pair: DexPair;
}

export function TokenCard({ pair }: TokenCardProps) {
  const { baseToken, priceUsd, liquidity, priceChange, dexId, url } = pair;
  const pct24h = priceChange?.h24;
  const [imgError, setImgError] = useState(false);
  const hasImage = pair.info?.imageUrl && !imgError;

  return (
    <article
      className="spl-card"
      aria-label={`Token ${baseToken.name} (${baseToken.symbol})`}
    >
      {/* Cabecera: avatar + identidad + dex badge */}
        <div className="spl-card__head">
            <div className="spl-card__avatar" aria-hidden="true">
            {hasImage ? (
                <img 
                src={pair.info?.imageUrl} 
                alt={`Logo de ${baseToken.name}`} 
                onError={() => setImgError(true)}
                />
            ) : (
                tokenInitial(baseToken.name)
            )}
            </div>

            <div className="spl-card_identity">
                <div className="spl-card__name" title={baseToken.name}>
                    {baseToken.name}
                </div>
                <div className="spl-card__symbol" aria-label={`Símbolo: ${baseToken.symbol}`}>
                    {baseToken.symbol}
                </div>
            </div>

            {dexId && (
            <span className="spl-card__dex-badge" aria-label={`DEX: ${dexId}`}>
                {dexId.charAt(0).toUpperCase() + dexId.slice(1)}
            </span>
            )}
        </div>
        <dl className="spl-card__stats">
          <div className="spl-stat">
            <dt className="spl-stat__label">Precio USD</dt>
            <dd className="spl-stat__value" aria-live="polite">
              {formatPrice(priceUsd)}
            </dd>
          </div>

        <div className="spl-stat">
          <dt className="spl-stat__label">Cambio 24h</dt>
          <dd
            className={`spl-stat__value ${changeClass(pct24h)}`}
            aria-label={`Variación en 24 horas: ${formatChange(pct24h)}`}
          >
            {formatChange(pct24h)}
          </dd>
        </div>

        {/* Liquidez */}
        <div className="spl-stat">
          <dt className="spl-stat__label">Liquidez</dt>
          <dd className="spl-stat__value">
            {formatLiquidity(liquidity?.usd)}
          </dd>
        </div>

        {/* Volumen 24h */}
        <div className="spl-stat">
          <dt className="spl-stat__label">Volumen 24h</dt>
          <dd className="spl-stat__value">
            {formatLiquidity(pair.volume?.h24)}
          </dd>
        </div>
      </dl>

      <footer className="spl-card__footer">
        <span
          className="spl-card__address"
          title={baseToken.address}
          aria-label={`Dirección del token: ${baseToken.address}`}
        >
          {shortAddress(baseToken.address)}
        </span>

        {url && (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="spl-card__link"
            aria-label={`Ver ${baseToken.symbol} en Dexscreener (abre en nueva pestaña)`}
          >
              Ver par
              <svg
                width="10"
                height="10"
                viewBox="0 0 12 12"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M2.5 9.5L9.5 2.5M9.5 2.5H4.5M9.5 2.5V7.5"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
          </a>
        )}
      </footer>
    </article>
  );
}

// -------------------------------------------------------------------------
// BARRA DE STATS RESUMEN (encima del grid de resultados)
// -------------------------------------------------------------------------

interface StatsBarProps {
  pairs: DexPair[];
  query: string;
}

function StatsBar({ pairs, query }: StatsBarProps) {
  // Precio más alto encontrado
  const highestPrice = pairs
    .map(p => parseFloat(p.priceUsd || '0'))
    .filter(n => !isNaN(n) && n > 0)
    .reduce((a, b) => Math.max(a, b), 0);

  // Liquidez total sumada
  const totalLiquidity = pairs
    .reduce((acc, p) => acc + (p.liquidity?.usd ?? 0), 0);

  // Variación promedio 24h
  const changes = pairs
    .map(p => p.priceChange?.h24)
    .filter((n): n is number => n !== undefined);
    
  const avgChange = changes.length
    ? changes.reduce((a, b) => a + b, 0) / changes.length
    : undefined;

    return (
    <div className="spl-stats-bar" role="region" aria-label="Resumen de resultados">
      <div className="spl-stats-bar__item">
        <span className="spl-stats-bar__label">Pares encontrados</span>
        <span className="spl-stats-bar__value spl-stats-bar__value--purple">
          {pairs.length}
        </span>
      </div>

      <div className="spl-stats-bar__item">
        <span className="spl-stats-bar__label">Precio más alto</span>
        <span className="spl-stats-bar__value">
          {highestPrice > 0 ? formatPrice(highestPrice.toString()) : '—'}
        </span>
      </div>

      <div className="spl-stats-bar__item">
        <span className="spl-stats-bar__label">Liquidez total</span>
        <span className="spl-stats-bar__value spl-stats-bar__value--green">
          {formatLiquidity(totalLiquidity)}
        </span>
      </div>

      <div className="spl-stats-bar__item">
        <span className="spl-stats-bar__label">Variación prom. 24h</span>
        <span
          className={`spl-stats-bar__value ${
            avgChange !== undefined
              ? avgChange >= 0
                ? 'spl-stats-bar__value--green'
                : ''
              : ''
          }`}
          style={
            avgChange !== undefined && avgChange < 0
              ? { color: 'var(--color-negative)' }
              : undefined
          }
        >
          {formatChange(avgChange)}
        </span>
      </div>

      {query && (
        <div className="spl-stats-bar__item">
          <span className="spl-stats-bar__label">Búsqueda</span>
          <span
            className="spl-stats-bar__value"
            style={{ fontSize: '11px', wordBreak: 'break-all', fontFamily: 'var(--font-mono)' }}
          >
            {query.length > 20 ? `${query.slice(0, 10)}...${query.slice(-6)}` : query}
          </span>
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------------------
// ICONO DE BÚSQUEDA (SVG inline)
// -------------------------------------------------------------------------

function SearchIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
      <path
        d="M20 20l-3-3"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function Index() {
  const [query, setQuery] = useState('');
  const [uiState, setUiState] = useState<UIState>('idle');
  const [results, setResults] = useState<DexPair[]>([]);
  const [lastQuery, setLastQuery] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const inputRef = useRef<HTMLInputElement>(null);

  const fetchToken = useCallback(async (rawQuery: string) => {
  const trimmed = rawQuery.trim();
  if (!trimmed) {
    inputRef.current?.focus();
    return;
  }

  setUiState('loading');
  setLastQuery(trimmed);

  try {
    // 1. Detectar si el input es una address de Solana (Base58, 32-44 caracteres)
    const isSolanaAddress = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(trimmed);
    
    // 2. Rutear al endpoint adecuado según el tipo de input
    const url = isSolanaAddress 
      ? `https://api.dexscreener.com/tokens/v1/solana/${trimmed}`
      : `https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(trimmed)}`;

    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    
    // 3. Normalizar la data. 
    // /tokens/v1/ devuelve un Array. /search devuelve { pairs: Array }
    let rawPairs: DexPair[] = [];
    if (isSolanaAddress) {
      rawPairs = Array.isArray(data) ? data : [];
    } else {
      rawPairs = data.pairs ?? [];
    }

    // 4. Filtrar y ordenar resultados
    const solanaPairs = rawPairs
      .filter(p => p.chainId === 'solana')
      .sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0))
      .slice(0, MAX_RESULTS);

    if (solanaPairs.length === 0) {
      setUiState('empty');
    } else {
      setResults(solanaPairs);
      setUiState('results');
    }
  } catch (err) {
    const message =
      err instanceof TypeError
        ? 'No se pudo conectar con el servidor. Verifica tu conexión a internet.'
        : 'Error al conectar con el servidor. Intenta de nuevo en unos momentos.';
    setErrorMsg(message);
    setUiState('error');
  }
}, []);

  /** Handler del formulario de búsqueda */
  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchToken(query);
  };

  /** Permite buscar al presionar Enter en el input */
  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      fetchToken(query);
    }
  };

  const isLoading = uiState === 'loading';

  // -------------------------------------------------------------------------
  // RENDER DEL ÁREA DE RESULTADOS
  // -------------------------------------------------------------------------

  function renderContent() {
    switch (uiState) {
      /* ─── Cargando ─── */
      case 'loading':
        return <SkeletonGrid />;

      /* ─── Error de red / API ─── */
      case 'error':
        return (
          <div className="spl-state" role="alert" aria-live="assertive">
            <div className="spl-state__icon spl-state__icon--error" aria-hidden="true">
              ⚠️
            </div>
            <h2 className="spl-state__title">Algo salió mal</h2>
            <p className="spl-state__desc">{errorMsg}</p>
            <button
              className="spl-state__retry-btn"
              onClick={() => fetchToken(lastQuery)}
              aria-label="Reintentar la búsqueda"
            >
              Reintentar
            </button>
          </div>
        );

              /* ─── Sin resultados ─── */
      case 'empty':
        return (
          <div className="spl-state" role="status" aria-live="polite">
            <div className="spl-state__icon spl-state__icon--empty" aria-hidden="true">
              🔍
            </div>
            <h2 className="spl-state__title">Token no encontrado</h2>
            <p className="spl-state__desc">
              No se encontró ningún token SPL para{' '}
              <strong style={{ color: 'var(--sol-purple)', fontFamily: 'var(--font-mono)', fontSize: '13px' }}>
                {lastQuery}
              </strong>
              . Verifica la dirección del contrato o prueba con un símbolo diferente.
            </p>
          </div>
        );

      /* ─── Resultados ─── */
      case 'results':
        return (
          <>
            <StatsBar pairs={results} query={lastQuery} />

            <div className="spl-results__header">
              <span className="spl-results__title">Pares en Solana</span>
              <span className="spl-results__count" aria-live="polite">
                {results.length} par{results.length !== 1 ? 'es' : ''}
              </span>
            </div>

            <div
              className="spl-grid"
              role="list"
              aria-label={`${results.length} pares encontrados para ${lastQuery}`}
            >
              {results.map(pair => (
                <div role="listitem" key={`${pair.pairAddress}-${pair.dexId}`}>
                  <TokenCard pair={pair} />
                </div>
              ))}
            </div>
          </>
        );

    /* ─── Idle (estado inicial) ─── */
      default:
        return (
          <div className="spl-state">
            <div className="spl-state__icon spl-state__icon--idle" aria-hidden="true">
              🪐
            </div>
            <h2 className="spl-state__title">Explora cualquier token SPL</h2>
            <p className="spl-state__desc">
              Ingresa la dirección del contrato o el símbolo del token en el buscador
              para ver precio, liquidez y variación en tiempo real.
            </p>
          </div>
        );
    }
  }
    // -------------------------------------------------------------------------
  // JSX PRINCIPAL
  // -------------------------------------------------------------------------

  return (
    <div className="spl-app">
      {/* ─── Header ─── */}
      <header className="spl-header" role="banner">
        <a href="/" className="spl-logo" aria-label="SPL Explorer - inicio">
          <div className="spl-logo__icon" aria-hidden="true">🌀</div>
          <span className="spl-logo__name">
            SPL<span>Explorer</span>
          </span>
        </a>

        <div className="spl-header__badge" aria-label="Red activa: Solana Mainnet">
          <span className="spl-header__badge-dot" aria-hidden="true" />
          Solana Mainnet
        </div>
      </header>

      {/* ─── Main ─── */}
      <main className="spl-main" id="main-content" role="main">
        {/* ─── Hero ─── */}
        <section
          className="spl-hero"
          aria-labelledby="hero-title"
        >
          <div className="spl-hero__eyebrow" aria-hidden="true">
            ⚡ Powered by Dexscreener
          </div>

          <h1 className="spl-hero__title" id="hero-title">
            Explora tokens{' '}
            <span className="spl-hero__title-accent">SPL en Solana</span>{' '}
            en tiempo real
          </h1>

          <p className="spl-hero__subtitle">
            Consulta precio, liquidez y variación de cualquier token de la red Solana.
            Solo ingresa la dirección del contrato o el símbolo.
          </p>
        </section>
                {/* ─── Buscador ─── */}
        <section
          className="spl-search"
          aria-label="Buscador de tokens SPL"
        >
          <form
            className="spl-search__form"
            onSubmit={handleSearch}
            role="search"
            aria-label="Buscar token SPL por dirección o símbolo"
          >
            <div className="spl-search__wrapper">
              <SearchIcon className="spl-search__icon" />
              <input
                ref={inputRef}
                id="token-search"
                type="search"
                className="spl-search__input"
                placeholder="Dirección del contrato o símbolo (ej. SOL, JUP...)"
                value={query}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={uiState === 'loading'}
                autoComplete="off"
                spellCheck={false}
                aria-label="Dirección del contrato o símbolo del token SPL"
                aria-describedby="search-hint"
                aria-busy={uiState === 'loading'}
              />
            </div>

            <button
              type="submit"
              className="spl-search__btn"
              disabled={uiState === 'loading' || !query.trim()}
              aria-label={uiState === 'loading' ? 'Buscando token, por favor espera...' : 'Buscar token'}
              aria-disabled={uiState === 'loading'}
            >
              {uiState === 'loading' ? (
                <>
                  <span className="spl-spinner" aria-hidden="true" />
                  Buscando...
                </>
              ) : (
                <>
                  <SearchIcon />
                  Buscar
                </>
              )}
            </button>
          </form>
                  <p className="spl-search__hint" id="search-hint">
            Ejemplo:{' '}
            <code>So11111111111111111111111111111111111111112</code>{' '}
            para SOL nativo
          </p>
        </section>

        {/* ─── Área de resultados ─── */}
        <section
          className="spl-results"
          aria-label="Resultados de la búsqueda"
          aria-live="polite"
        >
          {renderContent()}
        </section>
      </main>

      {/* ─── Footer ─── */}
      <footer className="spl-footer" role="contentinfo">
        <span className="spl-footer__copy">
          © 2026 SPL Explorer · Datos por{' '}
          <a
            href="https://dexscreener.com"
            target="_blank"
            rel="noopener noreferrer"
            className="spl-footer__link"
            style={{ display: 'inline' }}
            aria-label="Dexscreener (abre en nueva pestaña)"
          >
            Dexscreener
          </a>
        </span>

        <nav className="spl-footer__links" aria-label="Enlaces del pie de página">
          <a
            href="https://dexscreener.com"
            target="_blank"
            rel="noopener noreferrer"
            className="spl-footer__link"
            aria-label="Documentación de la API (abre en nueva pestaña)"
          >
            API Docs
          </a>
                  <a
            href="https://solana.com"
            target="_blank"
            rel="noopener noreferrer"
            className="spl-footer__link"
            aria-label="Sitio oficial de Solana (abre en nueva pestaña)"
          >
            Solana
          </a>
        </nav>
      </footer>
    </div>
  );
}
