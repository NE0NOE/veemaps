/**
 * VeeMaps - Geodesic Trilateration Engine
 * Mathematical Geodesic Multilateration & Circle Intersection Solver
 * Supports WGS-84 ellipsoid local curvature projection and spherical Haversine mode.
 */

class TrilaterationSolver {
  constructor(options = {}) {
    this.EARTH_RADIUS = options.earthRadius || 6371000; // Spherical mean radius (m)
    this.WGS84_A = 6378137.0; // WGS-84 semi-major axis (m)
    this.WGS84_E2 = 0.0066943799901413165; // WGS-84 first eccentricity squared
    this.earthModel = options.earthModel || 'wgs84';
    this.tolerance = options.tolerance || 0.05; // convergence tolerance in meters
    this.maxIterations = options.maxIterations || 100;
  }

  setEarthModel(model) {
    this.earthModel = model === 'haversine' ? 'haversine' : 'wgs84';
  }

  /**
   * Compute meters per radian in North (M) and East (N * cos(phi)) at reference latitude
   */
  getLocalRadii(refLat) {
    const refPhi = this.toRadians(refLat);
    if (this.earthModel === 'wgs84') {
      const sinPhi = Math.sin(refPhi);
      const denom = 1 - this.WGS84_E2 * sinPhi * sinPhi;
      const sqrtDenom = Math.sqrt(denom);
      const M = (this.WGS84_A * (1 - this.WGS84_E2)) / (denom * sqrtDenom);
      const N = this.WGS84_A / sqrtDenom;
      return {
        meridianRadius: M,
        parallelRadius: N * Math.cos(refPhi)
      };
    }
    return {
      meridianRadius: this.EARTH_RADIUS,
      parallelRadius: this.EARTH_RADIUS * Math.cos(refPhi)
    };
  }

  toRadians(degrees) {
    return (degrees * Math.PI) / 180;
  }

  toDegrees(radians) {
    return (radians * 180) / Math.PI;
  }

  /**
   * Geodesic distance in meters (Vincenty inverse on WGS-84 ellipsoid, or Haversine sphere)
   */
  getDistance(lat1, lon1, lat2, lon2) {
    if (this.earthModel === 'wgs84') {
      const a = this.WGS84_A;
      const f = 1 / 298.257223563;
      const b = a * (1 - f);
      const phi1 = this.toRadians(lat1);
      const phi2 = this.toRadians(lat2);
      const L = this.toRadians(lon2 - lon1);

      const U1 = Math.atan((1 - f) * Math.tan(phi1));
      const U2 = Math.atan((1 - f) * Math.tan(phi2));
      const sinU1 = Math.sin(U1);
      const cosU1 = Math.cos(U1);
      const sinU2 = Math.sin(U2);
      const cosU2 = Math.cos(U2);

      let lambda = L;
      let lambdaP = 2 * Math.PI;
      let iterLimit = 40;
      let sinSigma = 0;
      let cosSigma = 0;
      let sigma = 0;
      let sinAlpha = 0;
      let cosSqAlpha = 0;
      let cos2SigmaM = 0;

      while (Math.abs(lambda - lambdaP) > 1e-12 && --iterLimit > 0) {
        const sinLambda = Math.sin(lambda);
        const cosLambda = Math.cos(lambda);
        sinSigma = Math.sqrt(
          (cosU2 * sinLambda) * (cosU2 * sinLambda) +
          (cosU1 * sinU2 - sinU1 * cosU2 * cosLambda) * (cosU1 * sinU2 - sinU1 * cosU2 * cosLambda)
        );
        if (sinSigma === 0) return 0; // Co-incident points
        cosSigma = sinU1 * sinU2 + cosU1 * cosU2 * cosLambda;
        sigma = Math.atan2(sinSigma, cosSigma);
        sinAlpha = (cosU1 * cosU2 * sinLambda) / sinSigma;
        cosSqAlpha = 1 - sinAlpha * sinAlpha;
        cos2SigmaM = cosSqAlpha !== 0 ? cosSigma - (2 * sinU1 * sinU2) / cosSqAlpha : 0;
        const C = (f / 16) * cosSqAlpha * (4 + f * (4 - 3 * cosSqAlpha));
        lambdaP = lambda;
        lambda =
          L +
          (1 - C) *
            f *
            sinAlpha *
            (sigma + C * sinSigma * (cos2SigmaM + C * cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM)));
      }

      if (iterLimit > 0) {
        const uSq = (cosSqAlpha * (a * a - b * b)) / (b * b);
        const A = 1 + (uSq / 16384) * (4096 + uSq * (-768 + uSq * (320 - 175 * uSq)));
        const B = (uSq / 1024) * (256 + uSq * (-128 + uSq * (74 - 47 * uSq)));
        const deltaSigma =
          B *
          sinSigma *
          (cos2SigmaM +
            (B / 4) *
              (cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM) -
                (B / 6) * cos2SigmaM * (-3 + 4 * sinSigma * sinSigma) * (-3 + 4 * cos2SigmaM * cos2SigmaM)));
        return b * A * (sigma - deltaSigma);
      }
    }

    const phi1 = this.toRadians(lat1);
    const phi2 = this.toRadians(lat2);
    const deltaPhi = this.toRadians(lat2 - lat1);
    const deltaLambda = this.toRadians(lon2 - lon1);

    const a =
      Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
      Math.cos(phi1) * Math.cos(phi2) *
      Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return this.EARTH_RADIUS * c;
  }

  /**
   * Compute initial bearing from Point 1 to Point 2 in degrees (0-360)
   */
  getBearing(lat1, lon1, lat2, lon2) {
    const phi1 = this.toRadians(lat1);
    const phi2 = this.toRadians(lat2);
    const deltaLambda = this.toRadians(lon2 - lon1);

    const y = Math.sin(deltaLambda) * Math.cos(phi2);
    const x =
      Math.cos(phi1) * Math.sin(phi2) -
      Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLambda);

    const theta = Math.atan2(y, x);
    return (this.toDegrees(theta) + 360) % 360;
  }

  /**
   * Destination point given start, bearing and distance
   */
  getDestinationPoint(lat, lon, bearingDeg, distanceMeters) {
    const radius = this.earthModel === 'wgs84' ? this.WGS84_A : this.EARTH_RADIUS;
    const delta = distanceMeters / radius;
    const theta = this.toRadians(bearingDeg);
    const phi1 = this.toRadians(lat);
    const lambda1 = this.toRadians(lon);

    const phi2 = Math.asin(
      Math.sin(phi1) * Math.cos(delta) +
      Math.cos(phi1) * Math.sin(delta) * Math.cos(theta)
    );

    const lambda2 =
      lambda1 +
      Math.atan2(
        Math.sin(theta) * Math.sin(delta) * Math.cos(phi1),
        Math.cos(delta) - Math.sin(phi1) * Math.sin(phi2)
      );

    return {
      lat: this.toDegrees(phi2),
      lng: ((this.toDegrees(lambda2) + 540) % 360) - 180
    };
  }

  /**
   * Project geographic coordinates (lat, lon) to local Cartesian plane (x, y in meters)
   * centered around (refLat, refLon)
   */
  projectToLocalPlane(lat, lon, refLat, refLon) {
    const { meridianRadius, parallelRadius } = this.getLocalRadii(refLat);
    const deltaLambda = this.toRadians(lon - refLon);
    const deltaPhi = this.toRadians(lat - refLat);

    const x = parallelRadius * deltaLambda;
    const y = meridianRadius * deltaPhi;
    return { x, y };
  }

  /**
   * Unproject local Cartesian plane (x, y in meters) back to geographic (lat, lon)
   */
  unprojectFromLocalPlane(x, y, refLat, refLon) {
    const { meridianRadius, parallelRadius } = this.getLocalRadii(refLat);
    const safeParallel = Math.abs(parallelRadius) > 1e-3 ? parallelRadius : 1e-3;
    const lat = refLat + this.toDegrees(y / meridianRadius);
    const lon = refLon + this.toDegrees(x / safeParallel);
    return { lat, lng: lon };
  }

  /**
   * Calculate exact 2-circle intersections on local plane
   */
  getCircleIntersections(o1, o2, refLat, refLon) {
    const p1 = this.projectToLocalPlane(o1.lat, o1.lng, refLat, refLon);
    const p2 = this.projectToLocalPlane(o2.lat, o2.lng, refLat, refLon);
    const r1 = o1.distance;
    const r2 = o2.distance;

    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const d = Math.hypot(dx, dy);

    if (d === 0) return [];

    if (d > r1 + r2) {
      const factor = r1 + (d - (r1 + r2)) / 2;
      const x = p1.x + (dx * factor) / d;
      const y = p1.y + (dy * factor) / d;
      const geo = this.unprojectFromLocalPlane(x, y, refLat, refLon);
      return [{ ...geo, isApproximate: true, gap: d - (r1 + r2) }];
    }

    if (d < Math.abs(r1 - r2)) {
      return [];
    }

    const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
    const hSquare = r1 * r1 - a * a;
    const h = Math.sqrt(Math.max(0, hSquare));

    const p2x = p1.x + (dx * a) / d;
    const p2y = p1.y + (dy * a) / d;

    if (h < 1e-4) {
      const geo = this.unprojectFromLocalPlane(p2x, p2y, refLat, refLon);
      return [{ ...geo, isTangent: true }];
    }

    const rx = -dy * (h / d);
    const ry = dx * (h / d);

    const i1 = this.unprojectFromLocalPlane(p2x + rx, p2y + ry, refLat, refLon);
    const i2 = this.unprojectFromLocalPlane(p2x - rx, p2y - ry, refLat, refLon);

    return [i1, i2];
  }

  /**
   * Main Trilateration / Multilateration Solver
   */
  solve(origins) {
    const activeOrigins = origins.filter((o) => o.enabled !== false && o.distance > 0);

    if (activeOrigins.length === 0) {
      return { status: 'no_data', message: 'No hay orígenes activos para calcular.' };
    }

    if (activeOrigins.length === 1) {
      const o = activeOrigins[0];
      return {
        status: 'single_origin',
        originCount: 1,
        message: '1 origen registrado: El objetivo se encuentra en cualquier punto sobre la circunferencia trazada.',
        origin: o,
        candidateCircle: { lat: o.lat, lng: o.lng, radius: o.distance }
      };
    }

    const refLat = activeOrigins.reduce((sum, o) => sum + o.lat, 0) / activeOrigins.length;
    const refLon = activeOrigins.reduce((sum, o) => sum + o.lng, 0) / activeOrigins.length;

    const allIntersections = [];
    for (let i = 0; i < activeOrigins.length; i++) {
      for (let j = i + 1; j < activeOrigins.length; j++) {
        const pts = this.getCircleIntersections(activeOrigins[i], activeOrigins[j], refLat, refLon);
        pts.forEach((pt) => {
          allIntersections.push({
            ...pt,
            pair: [activeOrigins[i].id || i, activeOrigins[j].id || j]
          });
        });
      }
    }

    if (activeOrigins.length === 2) {
      const intersections = this.getCircleIntersections(activeOrigins[0], activeOrigins[1], refLat, refLon);
      return {
        status: 'two_origins',
        originCount: 2,
        intersections,
        allIntersections,
        message: intersections.length === 2
          ? '2 intersecciones encontradas. Agrega un 3er origen para descartar el punto ambiguo.'
          : 'Círculos tangentes o aproximados.',
        recommendation: this.getRecommendedNextOrigin(activeOrigins, intersections)
      };
    }

    const localPoints = activeOrigins.map((o) => {
      const p = this.projectToLocalPlane(o.lat, o.lng, refLat, refLon);
      return { x: p.x, y: p.y, r: o.distance };
    });

    let currX = 0;
    let currY = 0;

    if (allIntersections.length > 0) {
      const validPts = allIntersections.map((p) => this.projectToLocalPlane(p.lat, p.lng, refLat, refLon));
      currX = validPts.reduce((acc, p) => acc + p.x, 0) / validPts.length;
      currY = validPts.reduce((acc, p) => acc + p.y, 0) / validPts.length;
    } else {
      currX = localPoints.reduce((acc, p) => acc + p.x, 0) / localPoints.length;
      currY = localPoints.reduce((acc, p) => acc + p.y, 0) / localPoints.length;
    }

    let lambda = 0.001;
    let converged = false;
    let iteration = 0;

    for (iteration = 0; iteration < this.maxIterations; iteration++) {
      let JtJ_00 = 0;
      let JtJ_01 = 0;
      let JtJ_11 = 0;
      let Jte_0 = 0;
      let Jte_1 = 0;
      let totalResidual = 0;

      for (let i = 0; i < localPoints.length; i++) {
        const p = localPoints[i];
        const dx = currX - p.x;
        const dy = currY - p.y;
        const d = Math.hypot(dx, dy) || 1e-6;
        const err = d - p.r;

        totalResidual += err * err;

        const jx = dx / d;
        const jy = dy / d;

        JtJ_00 += jx * jx;
        JtJ_01 += jx * jy;
        JtJ_11 += jy * jy;

        Jte_0 += jx * err;
        Jte_1 += jy * err;
      }

      const a = JtJ_00 + lambda;
      const b = JtJ_01;
      const c = JtJ_11 + lambda;
      const det = a * c - b * b;

      if (Math.abs(det) < 1e-12) {
        lambda *= 10;
        continue;
      }

      const deltaX = -(c * Jte_0 - b * Jte_1) / det;
      const deltaY = -(a * Jte_1 - b * Jte_0) / det;
      const stepSize = Math.hypot(deltaX, deltaY);

      if (stepSize < this.tolerance) {
        converged = true;
        currX += deltaX;
        currY += deltaY;
        break;
      }

      const nextX = currX + deltaX;
      const nextY = currY + deltaY;
      let nextResidual = 0;
      for (let i = 0; i < localPoints.length; i++) {
        const p = localPoints[i];
        const d = Math.hypot(nextX - p.x, nextY - p.y);
        const err = d - p.r;
        nextResidual += err * err;
      }

      if (nextResidual < totalResidual) {
        lambda = Math.max(1e-7, lambda / 10);
        currX = nextX;
        currY = nextY;
      } else {
        lambda *= 10;
      }
    }

    let sumSquaredErr = 0;
    const originsWithResiduals = activeOrigins.map((o, idx) => {
      const p = localPoints[idx];
      const calcDist = Math.hypot(currX - p.x, currY - p.y);
      const residual = calcDist - o.distance;
      sumSquaredErr += residual * residual;
      return {
        ...o,
        calculatedDistance: calcDist,
        residualMeters: residual
      };
    });

    const rmse = Math.sqrt(sumSquaredErr / activeOrigins.length);
    const estimatedGeo = this.unprojectFromLocalPlane(currX, currY, refLat, refLon);

    return {
      status: 'solved',
      earthModel: this.earthModel,
      originCount: activeOrigins.length,
      target: {
        lat: estimatedGeo.lat,
        lng: estimatedGeo.lng,
        accuracyMeters: rmse,
        confidenceRadius: Math.max(1.0, rmse * 1.96)
      },
      allIntersections,
      originsWithResiduals,
      iterations: iteration,
      converged,
      message: `Punto final localizado con precisión ±${rmse.toFixed(1)} m.`
    };
  }

  /**
   * Suggest a recommended angular bearing to place a 3rd origin for optimal GDOP
   */
  getRecommendedNextOrigin(activeOrigins, candidatePoints) {
    if (activeOrigins.length < 2 || candidatePoints.length < 2) return null;
    const p1 = candidatePoints[0];
    const p2 = candidatePoints[1];
    const bearing = this.getBearing(p1.lat, p1.lng, p2.lat, p2.lng);
    const midLat = (p1.lat + p2.lat) / 2;
    const midLng = (p1.lng + p2.lng) / 2;
    const separationMeters = this.getDistance(p1.lat, p1.lng, p2.lat, p2.lng);

    const perpBearing = (bearing + 90) % 360;
    const guideDistance = Math.max(150, Math.min(2500, separationMeters * 0.65));
    const guideEndA = this.getDestinationPoint(midLat, midLng, perpBearing, guideDistance);
    const guideEndB = this.getDestinationPoint(midLat, midLng, (perpBearing + 180) % 360, guideDistance);

    return {
      midLat,
      midLng,
      suggestedBearing: perpBearing,
      separationMeters,
      guideEndA,
      guideEndB,
      hint: `Coloca tu 3er origen en ángulo perpendicular (~${Math.round(perpBearing)}°) para descartar el punto ambiguo.`
    };
  }
}

if (typeof window !== 'undefined') {
  window.TrilaterationSolver = TrilaterationSolver;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = TrilaterationSolver;
}
