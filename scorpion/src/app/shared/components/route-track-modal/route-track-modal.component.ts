import { CommonModule, DOCUMENT } from '@angular/common';
import { Component, Inject, OnDestroy, Renderer2, TemplateRef, ViewChild } from '@angular/core';
import { BsModalRef, BsModalService } from 'ngx-bootstrap/modal';

declare const L: any;

export interface TrackingPoint {
  SeqNo: number;
  TrackingID?: number;
  DACode?: string;
  Latitude: number;
  Longitude: number;
  TrackDateTime?: string;
}

@Component({
  selector: 'app-route-track-modal',
  standalone: true,
  imports: [CommonModule],
  providers: [BsModalService],
  templateUrl: './route-track-modal.component.html',
  styleUrl: './route-track-modal.component.scss'
})
export class RouteTrackModalComponent implements OnDestroy {
  @ViewChild('trackModalTemplate', { static: true }) trackModalTemplate!: TemplateRef<any>;

  public modalRef?: BsModalRef;
  public summary: any = null;
  public points: TrackingPoint[] = [];
  public mapLoaded: boolean = false;
  public mapType: 'roadmap' | 'satellite' = 'roadmap';
  public totalDistanceKm: number = 0;

  private map: any;
  private tileLayer: any;
  private routeAbortController?: AbortController;

  constructor(
    private modalService: BsModalService,
    private renderer: Renderer2,
    @Inject(DOCUMENT) private document: Document
  ) {}

  showPopup(response: any): void {
    this.cleanupMap();
    this.mapLoaded = false;

    this.summary = response?.Table1?.[0] || {};
    const rawPoints = Array.isArray(response?.Table2) ? response.Table2 : [];

    this.points = rawPoints
      .map((pt: any, idx: number) => ({
        SeqNo: Number(pt?.SeqNo ?? idx + 1),
        TrackingID: pt?.TrackingID,
        DACode: pt?.DACode,
        Latitude: Number(pt?.Latitude),
        Longitude: Number(pt?.Longitude),
        TrackDateTime: pt?.TrackDateTime
      }))
      .filter(
        (pt: TrackingPoint) =>
          !isNaN(pt.Latitude) &&
          !isNaN(pt.Longitude) &&
          !(pt.Latitude === 0 && pt.Longitude === 0)
      )
      .sort((a: TrackingPoint, b: TrackingPoint) => a.SeqNo - b.SeqNo);

    this.totalDistanceKm = this.calculateDistanceKm(this.points);

    this.modalRef = this.modalService.show(this.trackModalTemplate, {
      backdrop: 'static',
      class: 'modal-xl modal-dialog-centered route-track-modal-dialog'
    });

    this.loadLeaflet().then(() => {
      setTimeout(() => this.initMap(), 120);
    });
  }

  private loadLeaflet(): Promise<void> {
    return new Promise((resolve) => {
      if ((window as any).L) {
        resolve();
        return;
      }

      if (!this.document.querySelector('link[data-leaflet-css="true"]')) {
        const css = this.renderer.createElement('link');
        css.rel = 'stylesheet';
        css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        css.setAttribute('data-leaflet-css', 'true');
        this.renderer.appendChild(this.document.head, css);
      }

      const existingScript = this.document.querySelector('script[data-leaflet-js="true"]') as HTMLScriptElement | null;
      if (existingScript) {
        if ((window as any).L) {
          resolve();
        } else {
          existingScript.addEventListener('load', () => resolve(), { once: true });
        }
        return;
      }

      const script = this.renderer.createElement('script');
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      script.setAttribute('data-leaflet-js', 'true');
      script.onload = () => resolve();
      this.renderer.appendChild(this.document.head, script);
    });
  }

  private async initMap(): Promise<void> {
    const mapContainer = this.document.getElementById('route-track-leaflet-map');
    if (!mapContainer) return;

    this.cleanupMap();

    const defaultCenter: [number, number] =
      this.points.length > 0
        ? [this.points[0].Latitude, this.points[0].Longitude]
        : [20.5937, 78.9629];

    this.map = L.map(mapContainer, {
      zoomControl: false,
      attributionControl: false
    }).setView(defaultCenter, 13);

    this.setMapType(this.mapType);

    if (this.points.length === 0) {
      this.mapLoaded = true;
      return;
    }

    const rawLatLngs: [number, number][] = this.points.map((p) => [p.Latitude, p.Longitude]);
    let routeLatLngs: [number, number][] = rawLatLngs;

    if (rawLatLngs.length >= 2) {
      const snapped = await this.fetchRoadRoute(rawLatLngs);
      if (snapped && snapped.length >= 2) {
        routeLatLngs = snapped;
      }
    }

    if (!this.map) return;

    // Dual-stroke blue/indigo route matching Google Maps style
    L.polyline(routeLatLngs, {
      color: '#1e1b4b',
      weight: 9,
      opacity: 0.85,
      lineJoin: 'round',
      lineCap: 'round'
    }).addTo(this.map);

    const innerRoute = L.polyline(routeLatLngs, {
      color: '#3b28cc',
      weight: 5,
      opacity: 0.98,
      lineJoin: 'round',
      lineCap: 'round'
    }).addTo(this.map);

    this.renderMarkers();

    if (routeLatLngs.length > 1) {
      this.map.fitBounds(innerRoute.getBounds(), { padding: [45, 45] });
    } else {
      this.map.setView(routeLatLngs[0], 15);
    }

    this.mapLoaded = true;
    setTimeout(() => {
      this.map?.invalidateSize();
    }, 100);
  }

  private renderMarkers(): void {
    if (!this.map || this.points.length === 0) return;

    const lastIdx = this.points.length - 1;

    this.points.forEach((pt, idx) => {
      const coord: [number, number] = [pt.Latitude, pt.Longitude];
      const formattedTime = this.formatDateTime(pt.TrackDateTime);

      if (idx === 0) {
        const startIcon = L.divIcon({
          html: `<div style="width:16px;height:16px;border-radius:50%;background:#ffffff;border:3.5px solid #111827;box-shadow:0 2px 5px rgba(0,0,0,0.4);"></div>`,
          className: '',
          iconSize: [16, 16],
          iconAnchor: [8, 8]
        });
        L.marker(coord, { icon: startIcon, zIndexOffset: 500 })
          .bindTooltip(`Start (#${pt.SeqNo}) • ${formattedTime}`, { direction: 'top', offset: [0, -8] })
          .bindPopup(this.buildPointPopupHtml('Start Point', pt, formattedTime))
          .addTo(this.map);
      } else if (idx === lastIdx) {
        const pinHtml = `
          <div style="position:relative;width:30px;height:38px;display:flex;align-items:center;justify-content:center;">
            <svg viewBox="0 0 24 32" width="30" height="38" style="filter:drop-shadow(0 3px 4px rgba(0,0,0,0.4));">
              <path d="M12 0C5.37 0 0 5.37 0 12c0 8.25 12 20 12 20s12-11.75 12-20C24 5.37 18.63 0 12 0z" fill="#dc2626" stroke="#ffffff" stroke-width="1.5"/>
              <circle cx="12" cy="11.5" r="4.2" fill="#7f1d1d"/>
            </svg>
          </div>
        `;
        const endIcon = L.divIcon({
          html: pinHtml,
          className: '',
          iconSize: [30, 38],
          iconAnchor: [15, 36],
          popupAnchor: [0, -34]
        });
        const label = this.summary?.IsLive ? 'Current Live Location' : 'Last Tracked Location';
        L.marker(coord, { icon: endIcon, zIndexOffset: 1000 })
          .bindTooltip(`${label} (#${pt.SeqNo}) • ${formattedTime}`, { direction: 'top', offset: [0, -32] })
          .bindPopup(this.buildPointPopupHtml(label, pt, formattedTime))
          .addTo(this.map);
      } else {
        L.circleMarker(coord, {
          radius: 4.5,
          fillColor: '#ffffff',
          color: '#1e1b4b',
          weight: 2,
          opacity: 1,
          fillOpacity: 1
        })
          .bindTooltip(`#${pt.SeqNo} • ${formattedTime}`, { direction: 'top', offset: [0, -4] })
          .bindPopup(this.buildPointPopupHtml(`Waypoint #${pt.SeqNo}`, pt, formattedTime))
          .addTo(this.map);
      }
    });
  }

  private buildPointPopupHtml(title: string, pt: TrackingPoint, formattedTime: string): string {
    return `
      <div style="font-size:12px;line-height:1.45;min-width:170px;">
        <div style="font-weight:700;color:#1e293b;margin-bottom:3px;">${title}</div>
        <div><strong>Seq:</strong> #${pt.SeqNo}</div>
        <div><strong>Time:</strong> ${formattedTime}</div>
        <div><strong>Lat / Lng:</strong> ${pt.Latitude.toFixed(5)}, ${pt.Longitude.toFixed(5)}</div>
      </div>
    `;
  }

  private async fetchRoadRoute(rawLatLngs: [number, number][]): Promise<[number, number][] | null> {
    try {
      this.routeAbortController?.abort();
      this.routeAbortController = new AbortController();
      const timeoutId = setTimeout(() => this.routeAbortController?.abort(), 3500);

      const sampled = this.sampleCoordinates(rawLatLngs, 25);
      const coordsQuery = sampled.map(([lat, lng]) => `${lng},${lat}`).join(';');
      const url = `https://router.project-osrm.org/route/v1/driving/${coordsQuery}?overview=full&geometries=geojson`;

      const res = await fetch(url, { signal: this.routeAbortController.signal });
      clearTimeout(timeoutId);

      if (!res.ok) return null;
      const data = await res.json();
      const geomCoords = data?.routes?.[0]?.geometry?.coordinates;
      if (Array.isArray(geomCoords) && geomCoords.length > 1) {
        return geomCoords.map((c: [number, number]) => [c[1], c[0]] as [number, number]);
      }
    } catch {
      // Fallback to raw Table2 coordinates polyline
    }
    return null;
  }

  private sampleCoordinates(coords: [number, number][], maxPoints: number): [number, number][] {
    if (coords.length <= maxPoints) return coords;
    const sampled: [number, number][] = [];
    const step = (coords.length - 1) / (maxPoints - 1);
    for (let i = 0; i < maxPoints; i++) {
      sampled.push(coords[Math.round(i * step)]);
    }
    return sampled;
  }

  private calculateDistanceKm(points: TrackingPoint[]): number {
    if (points.length < 2) return 0;
    let total = 0;
    for (let i = 1; i < points.length; i++) {
      total += this.haversineKm(
        points[i - 1].Latitude,
        points[i - 1].Longitude,
        points[i].Latitude,
        points[i].Longitude
      );
    }
    return Number(total.toFixed(2));
  }

  private haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  fitRouteBounds(): void {
    if (!this.map || this.points.length === 0) return;
    const bounds = L.latLngBounds(this.points.map((p) => [p.Latitude, p.Longitude]));
    this.map.fitBounds(bounds, { padding: [45, 45] });
  }

  setMapType(type: 'roadmap' | 'satellite'): void {
    this.mapType = type;
    if (!this.map) return;

    if (this.tileLayer) {
      this.map.removeLayer(this.tileLayer);
    }

    const url =
      type === 'satellite'
        ? 'https://{s}.google.com/vt/lyrs=s,h&x={x}&y={y}&z={z}'
        : 'https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}';

    this.tileLayer = L.tileLayer(url, {
      maxZoom: 20,
      subdomains: ['mt0', 'mt1', 'mt2', 'mt3']
    }).addTo(this.map);
  }

  zoomIn(): void {
    this.map?.zoomIn();
  }

  zoomOut(): void {
    this.map?.zoomOut();
  }

  toggleFullscreen(): void {
    const container = this.document.querySelector('.rt-map-wrapper');
    if (!container) return;

    if (!this.document.fullscreenElement) {
      container.requestFullscreen?.();
    } else {
      this.document.exitFullscreen?.();
    }
  }

  openStreetView(): void {
    if (!this.map) return;
    const center = this.map.getCenter();
    window.open(`https://www.google.com/maps?layer=c&cbll=${center.lat},${center.lng}`, '_blank');
  }

  formatDateTime(val?: string): string {
    if (!val) return '—';
    const d = new Date(val);
    if (isNaN(d.getTime())) return val;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const day = String(d.getDate()).padStart(2, '0');
    const month = months[d.getMonth()];
    const year = d.getFullYear();
    const hours = String(d.getHours()).padStart(2, '0');
    const mins = String(d.getMinutes()).padStart(2, '0');
    return `${day} ${month} ${year}, ${hours}:${mins}`;
  }

  close(): void {
    this.cleanupMap();
    this.modalRef?.hide();
  }

  private cleanupMap(): void {
    this.routeAbortController?.abort();
    if (this.map) {
      this.map.remove();
      this.map = null;
      this.tileLayer = null;
    }
  }

  ngOnDestroy(): void {
    this.cleanupMap();
  }
}
