import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { cameraRig } from '../game/input/input'
import { playerRig } from '../game/player/rig'
import { fetchOverview, loadedChunks, overview } from '../game/realWorld/chunkStore'
import { displayName } from '../game/realWorld/stadiums'
import type { WorldIndex } from '../game/realWorld/types'
import type { Overview } from '../game/realWorld/chunkStore'
import { cityView, mapOffset, panView, zoomView, type MapView } from './mapView'
import { fleet } from '../game/vehicle/fleet'
import { HOME } from '../game/fly/fly'
import { WORKSHOPS } from '../game/world/spots'
import { STATIONS } from '../game/world/stations'

/** Marks with a letter: workshops and the powered paraglider. */
const MARKS = [...WORKSHOPS.map(({ x, z }) => ({ x, z, letter: 'T', color: '#ff8a1f' })), { x: HOME.x, z: HOME.z, letter: 'P', color: '#4fc3f7' }]

const MINI_SIZE = 200
const MINI_RADIUS = 160
const ROAD_STYLE: Record<string, [string, number]> = {
  primary: ['#f2d58a', 3],
  secondary: ['#e8e0c4', 2.4],
  residential: ['#d6d0bf', 1.6],
  service: ['#b9b3a2', 1],
  footway: ['#9c9686', 0.7],
}
const CLUB_COLOR: Record<string, string> = { w462624889: '#e0343b', w73878564: '#3f6fd6' }

type Project = (v: number) => number

function ringPath(ctx: CanvasRenderingContext2D, ring: readonly number[], toX: Project, toY: Project): void {
  for (let i = 0; i + 1 < ring.length; i += 2) {
    const [x, y] = [toX(ring[i] ?? 0), toY(ring[i + 1] ?? 0)]
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
}

/** Whole-city base layer: parks, the river, main streets and the Circunvalación outline. */
function drawOverview(ctx: CanvasRenderingContext2D, o: Overview, toX: Project, toY: Project): void {
  if (o.boundary) {
    ctx.fillStyle = '#364c4a'
    ctx.beginPath()
    ringPath(ctx, o.boundary, toX, toY)
    ctx.fill()
  }
  ctx.fillStyle = '#51865e'
  ctx.beginPath()
  for (const r of o.parks) ringPath(ctx, r, toX, toY)
  ctx.fill()
  ctx.fillStyle = '#186286'
  ctx.beginPath()
  for (const r of o.water) ringPath(ctx, r, toX, toY)
  ctx.fill()
  for (const [k, color, width] of [['r', '#879f98', 0.45], ['s', '#e8e0c4', 0.95], ['p', '#f9cc7d', 1.45]] as const) {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.beginPath()
    for (const r of o.roads) {
      if (r.k !== k) continue
      for (let i = 0; i + 1 < r.p.length; i += 2) {
        const [x, y] = [toX(r.p[i] ?? 0), toY(r.p[i + 1] ?? 0)]
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
    }
    ctx.stroke()
  }
  if (o.boundary) {
    ctx.lineWidth = 1.5
    ctx.strokeStyle = '#ffd68a'
    ctx.setLineDash([5, 4])
    ctx.beginPath()
    ringPath(ctx, o.boundary, toX, toY)
    ctx.stroke()
    ctx.setLineDash([])
  }
}

function drawLocal(ctx: CanvasRenderingContext2D, index: WorldIndex, view: MapView, toX: Project, toY: Project): void {
  const half = Math.max(ctx.canvas.width, ctx.canvas.height) * 0.75 / view.scale
  const visible = [...loadedChunks.values()].filter((c) => {
    const x = (c.cx + 0.5) * index.chunkSize
    const z = (c.cz + 0.5) * index.chunkSize
    return Math.abs(x - view.cx) < half + index.chunkSize && Math.abs(z - view.cz) < half + index.chunkSize
  })
  const areas = new Set<string>()
  for (const c of visible)
    for (const a of c.areas) {
      if (areas.has(a.id)) continue
      areas.add(a.id)
      ctx.fillStyle = a.kind === 'water' ? '#186286' : '#51865e'
      ctx.beginPath()
      ringPath(ctx, a.ring, toX, toY)
      ctx.fill()
    }
  for (const kind of ['footway', 'service', 'residential', 'secondary', 'primary']) {
    const [color, width] = ROAD_STYLE[kind] ?? ['#ccc', 1]
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.beginPath()
    for (const c of visible)
      for (const r of c.roads) {
        if (r.kind !== kind) continue
        for (let i = 0; i + 1 < r.points.length; i += 2) {
          const [x, y] = [toX(r.points[i] ?? 0), toY(r.points[i + 1] ?? 0)]
          if (i === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
      }
    ctx.stroke()
  }
  ctx.fillStyle = '#b5683f'
  for (const c of visible)
    for (const b of c.buildings) {
      ctx.beginPath()
      ringPath(ctx, b.footprint, toX, toY)
      ctx.fill()
    }
}

/** Metres the minimap can move over its picture of the streets before a new one is drawn. */
const SLACK = 60
const CRISP = 2

/** The streets around the player as a picture, drawn once and then only moved and turned. */
const picture = { canvas: null as HTMLCanvasElement | null, cx: NaN, cz: NaN, scale: 0, chunks: '' }

function streetsPicture(index: WorldIndex, view: MapView): HTMLCanvasElement {
  const chunks = [...loadedChunks.keys()].join()
  const canvas = (picture.canvas ??= document.createElement('canvas'))
  const near = Math.abs(view.cx - picture.cx) < SLACK && Math.abs(view.cz - picture.cz) < SLACK
  if (near && picture.scale === view.scale && picture.chunks === chunks) return canvas
  Object.assign(picture, { cx: view.cx, cz: view.cz, scale: view.scale, chunks })
  // Turned, the corners of the map reach further than its sides.
  const size = Math.ceil((MINI_SIZE / 2) * Math.SQRT2 + SLACK * view.scale) * 2
  canvas.width = canvas.height = size * CRISP
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  ctx.scale(CRISP, CRISP)
  ctx.lineCap = ctx.lineJoin = 'round'
  drawLocal(ctx, index, view, (x) => size / 2 + (x - view.cx) * view.scale, (z) => size / 2 + (z - view.cz) * view.scale)
  return canvas
}

function drawBase(canvas: HTMLCanvasElement, index: WorldIndex, view: MapView, big: boolean, heading = 0, dpr = 1): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const w = canvas.width / dpr
  const h = canvas.height / dpr
  const toX = (x: number) => w / 2 + (x - view.cx) * view.scale
  const toY = (z: number) => h / 2 + (z - view.cz) * view.scale
  ctx.save()
  ctx.scale(dpr, dpr)
  ctx.fillStyle = big ? '#172a32' : '#364c4a'
  ctx.fillRect(0, 0, w, h)
  ctx.translate(w / 2, h / 2)
  ctx.rotate(heading)
  ctx.translate(-w / 2, -h / 2)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (big && overview) drawOverview(ctx, overview, toX, toY)
  else if (big) drawLocal(ctx, index, view, toX, toY)
  else {
    const streets = streetsPicture(index, view)
    const size = streets.width / CRISP
    ctx.drawImage(streets, toX(picture.cx) - size / 2, toY(picture.cz) - size / 2, size, size)
  }
  ctx.font = `bold ${big ? 13 : 11}px system-ui`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#8be04e'
  for (const dock of STATIONS) {
    const [x, y] = [toX(dock.x), toY(dock.z)]
    if (x < 0 || y < 0 || x > w || y > h) continue
    ctx.beginPath()
    ctx.arc(x, y, 3.5, 0, Math.PI * 2)
    ctx.fill()
  }
  for (const mark of MARKS) {
    const [x, y] = [toX(mark.x), toY(mark.z)]
    if (x < 0 || y < 0 || x > w || y > h) continue
    ctx.fillStyle = mark.color
    ctx.fillRect(x - 7, y - 7, 14, 14)
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(-heading)
    ctx.fillStyle = '#1b1206'
    ctx.fillText(mark.letter, 0, 1)
    ctx.restore()
  }
  ctx.textAlign = 'start'
  ctx.textBaseline = 'alphabetic'
  for (const s of index.stadiums) {
    const [x, y] = [toX(s.x), toY(s.z)]
    if (x < 0 || y < 0 || x > w || y > h) continue
    ctx.fillStyle = CLUB_COLOR[s.id] ?? '#999'
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(x, y, big ? 7 : 5, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    if (big) {
      ctx.fillStyle = '#fff'
      ctx.font = 'bold 14px system-ui'
      ctx.lineWidth = 4
      ctx.strokeStyle = '#15212b'
      const label = displayName(s)
      const left = x + 14 + ctx.measureText(label).width < w - 10 ? x + 14 : x - 14 - ctx.measureText(label).width
      ctx.strokeText(label, left, y + 4)
      ctx.fillText(label, left, y + 4)
    }
  }
  ctx.restore()
}

/** Patrol cars with their siren on, as flashing red/blue dots (same rotation as the map). */
function drawPatrols(canvas: HTMLCanvasElement, view: MapView, heading: number): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const w = canvas.width
  const h = canvas.height
  const blink = Math.floor(performance.now() / 250) % 2 === 0
  ctx.save()
  ctx.translate(w / 2, h / 2)
  ctx.rotate(heading)
  for (const v of fleet.live.values()) {
    if (v.role !== 'police') continue
    const x = (v.x - view.cx) * view.scale
    const y = (v.z - view.cz) * view.scale
    if (Math.hypot(x, y) > w / 2 - 6) continue
    ctx.fillStyle = v.siren ? (blink ? '#ff3344' : '#3d6bff') : '#9fb0d0'
    ctx.strokeStyle = '#111'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(x, y, 5, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  ctx.restore()
}

function drawPlayer(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const px = canvas.width / 2
  const py = canvas.height / 2
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = '#111'
  ctx.lineWidth = 2
  ctx.beginPath()
  // Arrow pointing up = where the camera looks.
  ctx.moveTo(px, py - 9)
  ctx.lineTo(px + 6, py + 7)
  ctx.lineTo(px, py + 3)
  ctx.lineTo(px - 6, py + 7)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
}

type MapAction = 'fit' | 'player' | 'in' | 'out'

function FullMap({ index, close }: { index: WorldIndex; close: () => void }) {
  const full = useRef<HTMLCanvasElement>(null)
  const player = useRef<HTMLSpanElement>(null)
  const action = useRef<(command: MapAction) => void>(null)

  useLayoutEffect(() => {
    const canvas = full.current
    const marker = player.current
    if (!canvas || !marker) return
    let fit = cityView(index, canvas.clientWidth, canvas.clientHeight)
    let view = fit
    let frame = 0
    let active = true
    let drag: { id: number; x: number; y: number } | null = null
    const updatePlayer = () => {
      const { x, y } = mapOffset(view, playerRig.position.x, playerRig.position.z)
      marker.style.transform = `translate(${x}px, ${y}px)`
    }
    // Only redraw the static overview on navigation, resize or data arrival.
    const redraw = () => {
      if (frame || !active) return
      frame = requestAnimationFrame(() => {
        frame = 0
        drawBase(canvas, index, view, true, 0, canvas.width / canvas.clientWidth)
        updatePlayer()
      })
    }
    const resize = () => {
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      if (!w || !h) return
      const dpr = Math.min(window.devicePixelRatio, 2)
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      const factor = view.scale / fit.scale
      fit = cityView(index, w, h)
      view = factor === 1 ? fit : { ...view, scale: fit.scale * factor }
      redraw()
    }
    action.current = (command) => {
      if (command === 'fit') view = fit
      else if (command === 'player') {
        view = { cx: playerRig.position.x, cz: playerRig.position.z, scale: Math.max(view.scale, fit.scale * 4) }
      } else view = zoomView(view, fit, command === 'in' ? 2 : 0.5)
      redraw()
    }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const rect = canvas.getBoundingClientRect()
      const delta = e.deltaY * (e.deltaMode === 0 ? 1 : 20)
      const factor = Math.exp(Math.max(-1, Math.min(1, -delta * 0.003)))
      view = zoomView(view, fit, factor, e.clientX - rect.left - rect.width / 2, e.clientY - rect.top - rect.height / 2)
      redraw()
    }
    const startDrag = (e: PointerEvent) => {
      if (e.button !== 0 || drag) return
      canvas.setPointerCapture(e.pointerId)
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
    }
    const move = (e: PointerEvent) => {
      if (drag?.id !== e.pointerId) return
      view = panView(view, e.clientX - drag.x, e.clientY - drag.y)
      drag.x = e.clientX
      drag.y = e.clientY
      redraw()
    }
    const endDrag = () => { drag = null }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    canvas.addEventListener('wheel', wheel, { passive: false })
    canvas.addEventListener('pointerdown', startDrag)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('lostpointercapture', endDrag)
    if (index.origin && !overview) void fetchOverview().then(redraw)
    const timer = window.setInterval(updatePlayer, 200)
    return () => {
      active = false
      action.current = null
      observer.disconnect()
      cancelAnimationFrame(frame)
      window.clearInterval(timer)
      canvas.removeEventListener('wheel', wheel)
      canvas.removeEventListener('pointerdown', startDrag)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('lostpointercapture', endDrag)
    }
  }, [index])

  return (
    <div className="fullmap" role="dialog" aria-modal="true" aria-label="Mapa de Rosario" onClick={(e) => { if (e.target === e.currentTarget) close() }}>
      <div className="fullmap-title">
        <strong>Rosario</strong>
        <span>● &nbsp;Tu posición</span>
        {index.boundary && <span className="map-limit">┄ &nbsp;Límite de la ciudad</span>}
        <div className="fullmap-north">N</div>
      </div>
      <div className="fullmap-frame">
        <canvas ref={full} aria-label="Mapa de Rosario. Usá la rueda para ampliar y arrastrá para moverte." />
        <span ref={player} className="fullmap-player" />
      </div>
      <div className="fullmap-tools">
        <button type="button" aria-label="Alejar" onClick={() => action.current?.('out')}>−</button>
        <button type="button" aria-label="Acercar" onClick={() => action.current?.('in')}>+</button>
        <button type="button" onClick={() => action.current?.('player')}>Mi ubicación</button>
        <button type="button" onClick={() => action.current?.('fit')}>Ver ciudad</button>
        <button type="button" onClick={close}>Cerrar <kbd>M</kbd></button>
      </div>
      <div className="fullmap-caption">
        <span>© colaboradores de OpenStreetMap · Municipalidad de Rosario (ODC-By) · Relieve: © DLR e.V. 2010-2014 y © Airbus Defence and Space GmbH 2014-2018, provisto por COPERNICUS (Unión Europea y ESA)</span>
        <span>Rueda para ampliar · Arrastrá para moverte</span>
      </div>
    </div>
  )
}

/** The minimap follows the camera. The full map always points north. */
export function Minimap({ index }: { index: WorldIndex }) {
  const mini = useRef<HTMLCanvasElement>(null)
  const [open, setOpen] = useState(false)
  const toggle = (): void => {
    if (document.pointerLockElement) document.exitPointerLock()
    setOpen((o) => !o)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.repeat) return
      if (e.code === 'KeyM') toggle()
      if (e.code === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (open) return
    const timer = window.setInterval(() => {
      if (!mini.current) return
      const p = playerRig.position
      const view = { cx: p.x, cz: p.z, scale: MINI_SIZE / 2 / MINI_RADIUS }
      drawBase(mini.current, index, view, false, cameraRig.yaw)
      drawPatrols(mini.current, view, cameraRig.yaw)
      drawPlayer(mini.current)
    }, 66)
    return () => window.clearInterval(timer)
  }, [index, open])

  return (
    <>
      <canvas ref={mini} className="minimap" title="Click para ampliar (M)" onClick={toggle} width={MINI_SIZE} height={MINI_SIZE} />
      {open && <FullMap index={index} close={() => setOpen(false)} />}
    </>
  )
}
