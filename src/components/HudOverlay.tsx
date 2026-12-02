import React from 'react';
import {
  ChevronsUp,
  CloudLightning,
  Crosshair,
  Flame,
  Heart,
  Pause,
  Rocket,
  Shield,
  Skull,
  Volume2,
  VolumeX,
  Wrench,
  Zap,
} from 'lucide-react';
import { GameMode, HudSnapshot, MathChallengeState, PowerType } from '../game/types';

interface HudOverlayProps {
  hud: HudSnapshot;
  mode: GameMode;
  math: MathChallengeState;
  muted: boolean;
  minimapRef: React.RefObject<HTMLCanvasElement | null>;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onAnswerChoice: (choiceIndex: number) => void;
  onActivateSlot: (slotIndex: number) => void;
  onMinimapTargetClick: (normX: number, normY: number) => void;
  onCancelTargeting: () => void;
}

const SLOT_KEYS = ['Q', 'E', 'R'];

const POWER_INFO: Record<
  PowerType,
  { label: string; short: string; border: string; bg: string; text: string }
> = {
  nitro: {
    label: 'NITRO TURBO',
    short: 'NITRO',
    border: 'border-sky-400',
    bg: 'bg-sky-950/90',
    text: 'text-sky-300',
  },
  shield: {
    label: 'EMBESTIDA TITAN',
    short: 'ESCUDO',
    border: 'border-amber-400',
    bg: 'bg-amber-950/90',
    text: 'text-amber-300',
  },
  repair: {
    label: 'REPARACIÓN +60',
    short: '+60 HP',
    border: 'border-emerald-400',
    bg: 'bg-emerald-950/90',
    text: 'text-emerald-300',
  },
  torpedo: {
    label: 'TORPEDO EXPLOSIVO',
    short: 'TORPEDO',
    border: 'border-rose-400',
    bg: 'bg-rose-950/90',
    text: 'text-rose-300',
  },
  fire: {
    label: 'PRENDER FUEGO',
    short: 'FUEGO',
    border: 'border-orange-400',
    bg: 'bg-orange-950/90',
    text: 'text-orange-300',
  },
  blink: {
    label: 'SALTO BLINK',
    short: 'BLINK',
    border: 'border-purple-400',
    bg: 'bg-purple-950/90',
    text: 'text-purple-300',
  },
  meteor: {
    label: 'METEORO GLOBAL',
    short: 'METEORO',
    border: 'border-red-500',
    bg: 'bg-red-950/90',
    text: 'text-red-300',
  },
  thunder: {
    label: 'TRUENO GLOBAL',
    short: 'TRUENO',
    border: 'border-yellow-400',
    bg: 'bg-yellow-950/90',
    text: 'text-yellow-300',
  },
};

function MeteorIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="9" cy="15" r="5" />
      <path d="M13 11L21 3" />
      <path d="M16 14L21 9" />
      <path d="M10 8L15 3" />
    </svg>
  );
}

function PowerIcon({ type, className }: { type: PowerType; className?: string }) {
  if (type === 'nitro') return <Zap className={className} />;
  if (type === 'shield') return <Shield className={className} />;
  if (type === 'repair') return <Wrench className={className} />;
  if (type === 'torpedo') return <Rocket className={className} />;
  if (type === 'fire') return <Flame className={className} />;
  if (type === 'meteor') return <MeteorIcon className={className} />;
  if (type === 'thunder') return <CloudLightning className={className} />;
  return <ChevronsUp className={className} />;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  mode,
  math,
  muted,
  minimapRef,
  onToggleMute,
  onTogglePause,
  onAnswerChoice,
  onActivateSlot,
  onMinimapTargetClick,
  onCancelTargeting,
}) => {
  const isTargeting =
    hud.targetingSlot !== null &&
    (hud.targetingPower === 'meteor' || hud.targetingPower === 'thunder');

  const handleMinimapClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isTargeting) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    onMinimapTargetClick(nx, ny);
  };
  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const hpBarColor =
    hpPct > 60 ? 'bg-emerald-500' : hpPct > 30 ? 'bg-amber-400' : 'bg-rose-500';

  const powerPct =
    hud.activePower && hud.powerMaxTimer > 0
      ? Math.max(0, Math.min(100, (hud.powerTimer / hud.powerMaxTimer) * 100))
      : 0;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none overflow-hidden">
      {/* Subtle red impact vignette */}
      {hud.damageFlash > 0.02 && (
        <div
          className="pointer-events-none absolute inset-0 border-[10px] border-rose-500/80"
          style={{ opacity: hud.damageFlash * 0.7 }}
        />
      )}

      {/* TOP-LEFT: Lap / Position / Eliminations / Score */}
      <div className="absolute left-4 top-4 flex flex-wrap items-center gap-2.5">
        <div className="rounded-lg border border-slate-700/90 bg-slate-950/90 px-3.5 py-2 shadow-lg">
          <div className="text-[10px] font-bold tracking-widest text-slate-400">
            {mode === 'race' ? 'VUELTA' : 'MODO DERBY'}
          </div>
          <div className="font-mono text-xl font-black text-white tabular-nums">
            {mode === 'race' ? (
              <>
                {hud.lap}
                <span className="text-sm font-bold text-slate-400">
                  /{hud.totalLaps}
                </span>
              </>
            ) : (
              <span className="text-amber-400">KO {hud.kills}/5</span>
            )}
          </div>
        </div>

        <div className="rounded-lg border border-slate-700/90 bg-slate-950/90 px-3.5 py-2 shadow-lg">
          <div className="text-[10px] font-bold tracking-widest text-slate-400">
            POSICIÓN
          </div>
          <div className="font-mono text-xl font-black text-sky-400 tabular-nums">
            {hud.position}
            <span className="text-sm font-bold text-slate-400">
              /{hud.totalCars}
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-700/90 bg-slate-950/90 px-3.5 py-2 shadow-lg">
          <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-widest text-slate-400">
            <Skull className="h-3.5 w-3.5 text-rose-400" />
            <span>KOs</span>
          </div>
          <div className="font-mono text-xl font-black text-rose-400 tabular-nums">
            {hud.kills}
          </div>
        </div>

        <div className="rounded-lg border border-slate-700/90 bg-slate-950/90 px-3.5 py-2 shadow-lg">
          <div className="text-[10px] font-bold tracking-widest text-slate-400">
            PUNTOS
          </div>
          <div className="font-mono text-xl font-black text-amber-300 tabular-nums">
            {hud.score}
          </div>
        </div>
      </div>

      {/* TOP-RIGHT: Audio Mute & Pause */}
      <div className="pointer-events-auto absolute right-4 top-4 flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleMute}
          title="Silenciar / Activar Audio (M)"
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700/90 bg-slate-950/90 text-slate-200 transition hover:border-sky-400 hover:text-white"
        >
          {muted ? <VolumeX className="h-5 w-5 text-rose-400" /> : <Volume2 className="h-5 w-5" />}
        </button>
        <button
          type="button"
          onClick={onTogglePause}
          title="Pausa (Esc)"
          className="flex h-10 items-center gap-1.5 rounded-lg border border-slate-700/90 bg-slate-950/90 px-3 text-xs font-bold tracking-wider text-slate-200 transition hover:border-sky-400 hover:text-white"
        >
          <Pause className="h-4 w-4" />
          <span>PAUSA</span>
        </button>
      </div>

      {/* STARTING TRAFFIC LIGHT & 3-SECOND COUNTDOWN */}
      {hud.countdownStep >= 0 && (
        <div className="absolute left-1/2 top-24 -translate-x-1/2">
          <div className="flex flex-col items-center gap-2.5 rounded-2xl border-2 border-slate-700 bg-slate-950/92 px-6 py-4 shadow-2xl">
            <div className="flex items-center gap-3.5 rounded-xl border border-slate-800 bg-slate-900 px-4 py-2.5">
              {/* Red Bulb */}
              <div
                className={`h-8 w-8 rounded-full border-2 transition-all duration-150 ${
                  hud.countdownStep === 3
                    ? 'border-rose-300 bg-rose-500 shadow-[0_0_22px_rgba(244,63,94,0.95)]'
                    : 'border-rose-950 bg-rose-950/70'
                }`}
              />
              {/* Amber / Yellow Bulb */}
              <div
                className={`h-8 w-8 rounded-full border-2 transition-all duration-150 ${
                  hud.countdownStep === 2 || hud.countdownStep === 1
                    ? 'border-amber-200 bg-amber-400 shadow-[0_0_22px_rgba(250,204,21,0.95)]'
                    : 'border-amber-950 bg-amber-950/70'
                }`}
              />
              {/* Green Bulb */}
              <div
                className={`h-8 w-8 rounded-full border-2 transition-all duration-150 ${
                  hud.countdownStep === 0
                    ? 'border-emerald-200 bg-emerald-400 shadow-[0_0_24px_rgba(52,211,153,0.95)]'
                    : 'border-emerald-950 bg-emerald-950/70'
                }`}
              />
            </div>

            <div
              className={`font-mono text-4xl font-black tracking-wider tabular-nums ${
                hud.countdownStep === 0
                  ? 'text-emerald-400'
                  : hud.countdownStep === 3
                    ? 'text-rose-400'
                    : 'text-amber-300'
              }`}
            >
              {hud.countdownStep === 0 ? '¡YA!' : hud.countdownStep}
            </div>
          </div>
        </div>
      )}

      {/* CENTER-TOP EVENT BANNER */}
      {hud.bannerText && hud.countdownStep < 0 && (
        <div className="absolute left-1/2 top-16 -translate-x-1/2">
          <div
            className="rounded-lg border border-slate-700 bg-slate-950/92 px-5 py-2 text-center text-sm font-black tracking-wider shadow-xl"
            style={{ color: hud.bannerColor }}
          >
            {hud.bannerText}
          </div>
        </div>
      )}

      {/* RESPAWN COUNTDOWN */}
      {hud.isRespawning && (
        <div className="absolute left-1/2 top-1/3 -translate-x-1/2 -translate-y-1/2">
          <div className="rounded-xl border-2 border-rose-500 bg-slate-950/95 px-6 py-4 text-center shadow-2xl">
            <div className="text-xs font-bold tracking-widest text-rose-400">
              REPARANDO CHASIS
            </div>
            <div className="mt-1 font-mono text-3xl font-black text-white tabular-nums">
              {hud.respawnTimer.toFixed(1)}s
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM-LEFT: 2D RADAR MINIMAP (Enlarged interactive aiming mode for Meteor & Thunder) */}
      <div
        className={`pointer-events-auto absolute bottom-4 left-4 rounded-xl border bg-slate-950/92 p-2 shadow-2xl transition-all duration-150 ${
          isTargeting
            ? 'border-emerald-400 ring-2 ring-emerald-400/50'
            : 'border-slate-700/90'
        }`}
      >
        <div className="mb-1 flex items-center justify-between gap-2 px-1 text-[10px] font-bold tracking-widest text-slate-400">
          {isTargeting && hud.targetingPower ? (
            <>
              <span className="flex items-center gap-1 text-emerald-300">
                <Crosshair className="h-3.5 w-3.5" />
                APUNTANDO {POWER_INFO[hud.targetingPower].short}
              </span>
              <button
                type="button"
                onClick={onCancelTargeting}
                className="rounded border border-slate-600 bg-slate-900 px-1.5 py-0.5 text-[9px] font-black text-slate-200 hover:border-rose-400 hover:text-rose-300"
              >
                ESC CANCELAR
              </button>
            </>
          ) : (
            <>
              <span>RADAR CIRCUITO</span>
              <span className="text-rose-400">● BAJO HP</span>
            </>
          )}
        </div>
        <canvas
          ref={minimapRef}
          width={isTargeting ? 368 : 186}
          height={isTargeting ? 272 : 138}
          onClick={handleMinimapClick}
          className={`block rounded-lg border ${
            isTargeting
              ? 'cursor-crosshair border-emerald-500/70'
              : 'border-slate-800'
          }`}
        />
        {isTargeting && (
          <div className="mt-1.5 flex items-center justify-between px-1 text-[10px] font-bold text-slate-300">
            <span>Clic en el circuito para lanzar ataque</span>
            <span className="text-emerald-400">Zona verde: Segura</span>
          </div>
        )}
      </div>

      {/* BOTTOM-RIGHT: ACTIVE POWER + 3 STACKABLE ABILITY SLOTS + HP BAR + SPEEDOMETER */}
      <div className="absolute bottom-4 right-4 flex flex-col items-end gap-2">
        {hud.slowTimer > 0 && (
          <div className="rounded-lg border border-rose-500 bg-rose-950/95 px-3 py-1.5 text-xs font-black tracking-wide text-rose-300 shadow-lg">
            RALENTIZADO: -30% VEL ({hud.slowTimer.toFixed(1)}s)
          </div>
        )}

        {hud.isAirborne && (
          <div className="rounded-lg border border-purple-400 bg-purple-950/95 px-3 py-1.5 text-xs font-black tracking-wide text-purple-300 shadow-lg">
            SALTO BLINK AÉREO
          </div>
        )}

        {hud.activePower && (
          <div className="w-60 rounded-lg border border-slate-700/90 bg-slate-950/92 px-3 py-2 shadow-lg">
            <div className="flex items-center justify-between text-xs font-black tracking-wide">
              <span
                className={`flex items-center gap-1.5 ${
                  hud.activePower === 'nitro'
                    ? 'text-sky-300'
                    : hud.activePower === 'fire'
                      ? 'text-orange-300'
                      : 'text-amber-300'
                }`}
              >
                <PowerIcon
                  type={hud.activePower}
                  className={`h-4 w-4 ${
                    hud.activePower === 'nitro'
                      ? 'text-sky-400'
                      : hud.activePower === 'fire'
                        ? 'text-orange-400'
                        : 'text-amber-400'
                  }`}
                />
                {POWER_INFO[hud.activePower].label}
              </span>
              <span className="font-mono text-white tabular-nums">
                {hud.powerTimer.toFixed(1)}s
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded bg-slate-800">
              <div
                className={`h-full ${
                  hud.activePower === 'nitro'
                    ? 'bg-sky-400'
                    : hud.activePower === 'fire'
                      ? 'bg-orange-500'
                      : 'bg-amber-400'
                }`}
                style={{ width: `${powerPct}%` }}
              />
            </div>
          </div>
        )}

        {/* 3-Slot Stackable Ability Inventory (Activate anytime with Q, E, R or click) */}
        <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-slate-700/90 bg-slate-950/92 p-1.5 shadow-xl">
          <div className="px-1.5 text-[9px] font-black tracking-widest text-slate-400">
            PODERES
            <div className="font-mono text-[10px] text-white tabular-nums">
              {hud.inventory.length}/3
            </div>
          </div>
          {[0, 1, 2].map((slotIdx) => {
            const pType = hud.inventory[slotIdx];
            const info = pType ? POWER_INFO[pType] : null;
            const isSlotArmed = hud.targetingSlot === slotIdx && !!pType;
            return (
              <button
                key={slotIdx}
                type="button"
                disabled={!pType}
                onClick={() => onActivateSlot(slotIdx)}
                title={
                  info
                    ? `${info.label} — Pulsa [${SLOT_KEYS[slotIdx]}] o clic para activar`
                    : `Ranura ${slotIdx + 1} vacía`
                }
                className={`relative flex h-12 w-16 flex-col items-center justify-center rounded-lg border-2 transition ${
                  info
                    ? `${info.border} ${info.bg} ${info.text} cursor-pointer hover:brightness-125 ${
                        isSlotArmed ? 'ring-2 ring-emerald-400 brightness-125' : ''
                      }`
                    : 'border-slate-800 bg-slate-900/70 text-slate-600'
                }`}
              >
                <span className="absolute left-1 top-0.5 font-mono text-[9px] font-black text-slate-300">
                  {SLOT_KEYS[slotIdx]}
                </span>
                {isSlotArmed && (
                  <span className="absolute right-1 top-0.5 font-mono text-[8px] font-black text-emerald-300">
                    MIRA
                  </span>
                )}
                {pType && info ? (
                  <>
                    <PowerIcon type={pType} className="h-4 w-4" />
                    <span className="mt-0.5 text-[9px] font-black leading-none">
                      {info.short}
                    </span>
                  </>
                ) : (
                  <span className="font-mono text-[10px] font-bold">---</span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-stretch gap-2.5">
          {/* Health Bar */}
          <div className="flex w-48 flex-col justify-between rounded-xl border border-slate-700/90 bg-slate-950/92 px-3.5 py-2.5 shadow-xl">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-black tracking-wider text-slate-300">
                <Heart className="h-3.5 w-3.5 text-rose-400" />
                BLINDAJE
              </span>
              <span className="font-mono text-sm font-black text-white tabular-nums">
                {hud.hp}/{hud.maxHp}
              </span>
            </div>
            <div className="mt-2 h-3.5 w-full overflow-hidden rounded bg-slate-800 p-0.5">
              <div
                className={`h-full rounded-sm transition-all duration-150 ${hpBarColor}`}
                style={{ width: `${hpPct}%` }}
              />
            </div>
          </div>

          {/* Speedometer */}
          <div className="flex w-32 flex-col items-end justify-center rounded-xl border border-slate-700/90 bg-slate-950/92 px-3.5 py-2 shadow-xl">
            <div className="font-mono text-3xl font-black leading-none text-white tabular-nums">
              {hud.speedKmh}
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-[10px] font-bold tracking-widest text-slate-400">
              {hud.isDrifting && (
                <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
                  DRIFT
                </span>
              )}
              <span>KM/H</span>
            </div>
          </div>
        </div>
      </div>

      {/* DIRECT RIGHT-SIDE MATH QUESTION + 3 ALTERNATIVES (No slow-mo, zero driving interruption) */}
      {math.active && math.card && (
        <div className="pointer-events-auto absolute right-2 top-14 sm:right-4 sm:top-16 w-[215px] sm:w-[290px] max-w-[88vw]">
          <div className="rounded-xl sm:rounded-2xl border-2 border-sky-400 bg-slate-950/94 p-2.5 sm:p-3.5 shadow-2xl">
            <div className="flex items-center justify-between gap-1.5 sm:gap-2">
              <div className="flex items-center gap-1">
                <Zap className="h-3 w-3 sm:h-4 sm:w-4 shrink-0 text-amber-400" />
                <span
                  className="rounded px-1 py-0.5 text-[9px] sm:text-[10px] font-black text-slate-950"
                  style={{ backgroundColor: math.card.accentColor }}
                >
                  {math.card.title}
                </span>
              </div>
              <span className="font-mono text-xs sm:text-sm font-black text-sky-400 tabular-nums">
                {Math.max(0, math.timeRemaining).toFixed(1)}s
              </span>
            </div>

            <div className="mt-0.5 text-[9px] sm:text-[10px] text-slate-400">
              Responde rápido ({math.card.subtitle})
            </div>

            {/* Timer bar */}
            <div className="my-1.5 sm:my-2 h-1 w-full overflow-hidden rounded bg-slate-800">
              <div
                className="h-full bg-sky-400"
                style={{
                  width: `${Math.max(0, (math.timeRemaining / Math.max(0.1, math.maxTime)) * 100)}%`,
                }}
              />
            </div>

            {/* Question */}
            <div className="rounded-lg sm:rounded-xl bg-slate-900 py-1.5 sm:py-2.5 text-center font-mono text-xl sm:text-2xl font-black text-amber-300 tabular-nums">
              {math.card.question} = ?
            </div>

            {math.feedback ? (
              <div
                className={`mt-2 rounded-lg border px-2.5 py-1.5 text-center text-[11px] sm:text-xs font-black ${
                  math.feedback.ok
                    ? 'border-emerald-500 bg-emerald-950/85 text-emerald-300'
                    : 'border-rose-500 bg-rose-950/85 text-rose-300'
                }`}
              >
                <div>{math.feedback.message}</div>
                {math.feedback.grantedPowers && math.feedback.grantedPowers.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1">
                    {math.feedback.grantedPowers.map((pType, idx) => {
                      const info = POWER_INFO[pType];
                      return (
                        <span
                          key={`${pType}-${idx}`}
                          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[9px] sm:text-[10px] font-black ${info.border} ${info.bg} ${info.text}`}
                        >
                          <PowerIcon type={pType} className="h-3 w-3" />
                          {info.short}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-2 grid grid-cols-3 gap-1.5 sm:gap-2">
                {math.card.choices.map((choice, idx) => (
                  <button
                    key={choice}
                    type="button"
                    onClick={() => onAnswerChoice(idx)}
                    className="flex flex-col items-center justify-center rounded-lg sm:rounded-xl border-2 border-slate-700 bg-slate-900 py-1.5 sm:py-2 transition hover:border-amber-400 hover:bg-amber-400 hover:text-slate-950"
                  >
                    <span className="text-[9px] sm:text-[10px] font-black text-sky-400">
                      [{idx + 1}]
                    </span>
                    <span className="font-mono text-base sm:text-lg font-black tabular-nums">
                      {choice}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
