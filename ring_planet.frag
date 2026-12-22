// ring_planet.frag
// Original: "Ring planet" by fpiaggio (2026-12-14, AI assisted)
// Source: https://www.shadertoy.com/view/NclfRN
// License: CC-BY-NC-SA-4.0 (https://creativecommons.org/licenses/by-nc-sa/4.0/)
// MarmaladeSkies haze 28 29 32  (the horizon's average colour: the world's fog fades into it, not the map's)
// Modifications for MarmaladeSkies: wired to native 360-degree Tribes 3D camera ray (vRay),
// positioned planet overhead in the sky with proper front/back ray guards, fwidth AA for
// sniper zoom, subtle audio reactivity, and Tribes horizon fog blending. The original's
// back-and-forth camera became a still view of a planet that always turns the same way.

const float PI = 3.14159265;

const vec3 solar = vec3(1.0, 0.868, 0.685), frost = vec3(0.28, 0.51, 0.91);

float sat(float x) {
    return clamp(x, 0.0, 1.0);
}

float sq(float x) {
    return x * x;
}

mat2 rot(float a) {
    return mat2(cos(a), sin(a), -sin(a), cos(a));
}

uvec2 hashCell(ivec2 cell) {
    uvec2 i = uvec2(cell) * uvec2(2246822519u, 3266489917u);
    i = (i ^ i.yx >> 13u) * uvec2(2246822519u, 668265263u);
    return (i ^ i.yx >> 15u) * 2246822519u;
}

float hash(ivec2 c) {
    return float(hashCell(c).x) * 2.32830644e-10;
}

float valueNoise(vec2 p) {
    ivec2 v = ivec2(floor(p));
    vec2 u = fract(p);
    u = u * u * (3.0 - 2.0 * u);
    return mix(mix(hash(v), hash(v + ivec2(1, 0)), u.x), mix(hash(v + ivec2(0, 1)), hash(v + 1), u.x),
        u.y) - 0.5;
}

float fbm(vec2 p) {
    float a = 0.0, w = 1.0;
    for (int i = 0; i < 5; i++) {
        a += w * valueNoise(p);
        p = mat2(1.61, 1.23, -1.23, 1.61) * p + 13.051;
        w *= 0.53;
    }
    return a;
}

float radial(float r, float freq, float width) {
    float a = freq * r;
    int i = int(floor(a));
    return (mix(hash(ivec2(i, 955)), hash(ivec2(i + 1, 955)), smoothstep(0.0, 1.0, fract(a)))
        - 0.5) * (1.0 - smoothstep(0.35, 1.8, width * freq));
}

float section(float r, float edge, float w, float x) {
    return 1.0 - smoothstep(x - w, x + w, abs(r - edge));
}

float ring(float r, float w) {
    float band = 0.09 * section(r, 1.294, w + 0.071, 0.16);
    band += 0.265 * section(r, 1.517, w + 0.011, 0.13);
    band += 0.85 * section(r, 1.785, w, 0.155);
    band += 0.32 * section(r, 1.962, w + 0.007, 0.024);
    band += 0.055 * section(r, 2.033, w, 0.028);
    band += 0.54 * section(r, 2.176, w, 0.11);
    band += 0.25 * section(r, 2.327, w + 0.001, 0.0038);
    band += 0.09 * section(r, 2.345, w + 0.003, 0.002);
    band += 0.047 * section(r, 2.51, w + 0.09, 0.15);
    band *= 1.0 - 0.85 * section(r, 1.817, w, 0.009);
    band *= 1.0 - 0.91 * section(r, 2.243, w, 0.008);
    band *= 1.0 - 0.77 * section(r, 1.587, w, 0.018);
    float detail = 0.75 * radial(r, 31.0, w) + 0.84 * radial(r, 81.0, w) + 0.59 * radial(r, 221.0, w)
        + 0.5 * radial(r, 593.0, w) + 0.49 * radial(r, 1817.0, w);
    return max(0.0, band * exp2(detail * 1.63));
}

vec3 starLayer(vec2 p, float th, float rad) {
    ivec2 i = ivec2(floor(p));
    float fade = hash(i);
    if (fade < th) return vec3(0.0);
    float k = (fade - th) / (1.0 - th);
    vec2 v = fract(p) - 0.14 - 0.72 * vec2(hashCell(i + 15)) * 2.32830644e-10;
    float q = dot(v, v) / sq(rad);
    return mix(vec3(1.0, 0.61, 0.3), vec3(0.36, 0.63, 1.0), hash(i - 50)) * (exp(-q)
        + 0.068 * exp(-q * 0.099)) * k * k * k;
}

vec3 sky(vec3 dir, vec3 sun) {
    vec2 p = vec2(atan(dir.x, -dir.z), asin(clamp(dir.y, -1.0, 1.0)));
    float n = fbm(p * vec2(13.0, 16.0));
    float y = abs(dir.y + 0.23 * dir.x - 0.125 + 0.091 * n);
    float a = exp(-7.2 * y + 3.15 * n + 1.2 * fbm(p * 44.0));
    vec3 space = vec3(0.00028, 0.00071, 0.0019)
        + a * mix(0.004 * vec3(1.0, 0.78, 0.52), 0.014 * frost, smoothstep(0.013, 0.23, y));
    space += starLayer(p * 202.0, 0.891, 0.069) * (0.16 + 0.31 * min(a, 1.0));
    space += starLayer(p * 89.0, 0.94, 0.049) * 0.72 + starLayer(p * 29.0, 0.976, 0.024) * 3.1;
    return space + solar * 0.17 * pow(sat(dot(dir, sun)), 17.0);
}

vec2 whirl(vec2 p, vec2 center, vec2 radius, float turn) {
    vec2 q = (p - center) / radius;
    return center + radius * (rot(turn * exp(-0.78 * dot(q, q))) * q);
}

// t drives the slow churn of the bands and storms. p.x is the longitude.
vec3 gasAt(vec2 p, float t) {
    float speed = 0.046 * sin(17.0 * p.y + 1.2) + 0.033 * sin(33.0 * p.y - 3.0);
    p.x += speed * t * 0.097;
    p = whirl(p, vec2(-0.08, 0.337), vec2(0.19, 0.093), -4.4 + 0.19 * t);
    p = whirl(p, vec2(0.58, 0.064), vec2(0.101, 0.061), 3.55);
    p = whirl(p, vec2(0.32, -0.267), vec2(0.19, 0.083), 5.0 - 0.23 * t);
    p = whirl(p, vec2(-0.42, 0.195), vec2(0.08, 0.05), 3.3);
    p.x += speed * t * 0.39;
    float turbulence = fbm(p * vec2(17.0, 27.0));
    p.y += 0.032 * turbulence + 0.016 * valueNoise(p * vec2(38.0, 76.0) + 5.0 * turbulence);
    float whorls = fbm(p * vec2(37.0, 111.0) + 1.8 * turbulence);
    float lat = p.y + 0.009 * whorls;
    float l = 0.47 + 0.125 * sin(20.0 * lat + 0.4) + 0.114 * sin(49.0 * lat - 1.4);
    l += 0.34 * valueNoise(vec2(15.0, lat * 27.0)) + 0.19 * valueNoise(vec2(17.0, lat * 79.0))
        + 0.156 * valueNoise(vec2(1.0, lat * 150.0));
    l += 0.095 * valueNoise(vec2(21.0, lat * 394.0)) + 0.14 * turbulence + 0.13 * whorls;
    vec3 albedo = mix(vec3(0.084, 0.026, 0.021), vec3(0.61, 0.305, 0.117), smoothstep(0.138, 0.55, l));
    albedo = mix(albedo, vec3(0.94, 0.848, 0.704), smoothstep(0.39, 0.83, l));
    albedo = mix(albedo, vec3(0.174, 0.32, 0.423), smoothstep(0.51, 0.98, abs(lat) + 0.06 * whorls));
    albedo += vec3(0.023, 0.052, 0.076) * smoothstep(0.4, 0.71, -lat);
    return albedo * (1.0 + 0.22 * whorls + 0.24 * l);
}

// `turn` is 0..1 over one rotation, and everything here repeats exactly with it.
vec3 atmosphere(vec3 normal, float turn) {
    float churn = 3.25 + 3.0 * sin(2.0 * PI * turn);
    float lon = mod(atan(normal.x, normal.z) + 2.0 * PI * turn + PI, 2.0 * PI) - PI;
    vec3 gas = gasAt(vec2(lon, normal.y), churn);
    // The pattern does not wrap around by itself: blend both ends where they meet.
    float seam = 0.5 * smoothstep(PI - 0.6, PI, abs(lon));
    if (seam > 0.0)
        gas = mix(gas, gasAt(vec2(lon - 2.0 * PI * sign(lon), normal.y), churn), seam);
    return gas;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
    vec3 d = normalize(vRay);
    // Convert Tribes Z-up ray into Y-up space.
    vec3 rdWorld = normalize(vec3(d.x, d.z, -d.y));

    float turn = fract(iTime / 180.0 + uMidTime / 900.0);
    const float s = 0.35; // position along the original's camera path
    float yaw = mix(-0.34, 0.611, s), elev = 0.421 - 0.292 * s;
    vec3 o = vec3(sin(yaw) * cos(elev), sin(elev), cos(yaw) * cos(elev));
    vec3 right = vec3(cos(yaw), 0.0, -sin(yaw)), up = cross(o, right);
    vec3 sun = normalize(vec3(-1.0, 0.42, 0.236));
    vec3 ro = o * (4.2 - 1.2 * s);

    // Anchor the planet high in the sky (~31 deg elevation) and rigidly rotate rdWorld
    // into the planet's local space so it tracks 360-degree Tribes look & sniper zoom.
    vec3 skyAnchor = normalize(vec3(0.24, 0.52, -0.82));
    vec3 sRight = normalize(cross(skyAnchor, vec3(0.0, 1.0, 0.0)));
    vec3 sUp = cross(sRight, skyAnchor);
    vec3 local = vec3(dot(rdWorld, sRight), dot(rdWorld, sUp), dot(rdWorld, skyAnchor));
    local.xy = rot(-0.32) * local.xy;
    vec3 rd = normalize(local.x * right + local.y * up - local.z * o);

    float rayStep = max(length(fwidth(rd)), 1e-4);
    float t = -dot(ro, rd);
    bool inFront = (t > 0.0);
    vec3 foot = ro + rd * t;
    float impact = length(foot);
    float px = max(t * rayStep, 1e-4);
    float tp = t - sqrt(max(0.0, 1.0 - impact * impact));

    bool hitRingPlane = (ro.y * rd.y < -1e-4);
    float tr = hitRingPlane ? (-ro.y / rd.y) : 1e9;
    vec3 xr = ro + tr * rd;
    float radius = length(xr);
    float footprint = hitRingPlane ? (0.62 * fwidth(radius)) : 0.01;
    float zenith = dot(foot / max(impact, 0.000001), sun);

    float pulse = 1.0 + 0.14 * uEnergy + 0.18 * uBeat;
    vec3 C = sky(rd, sun);

    if (inFront && impact < 1.0 + px) {
        vec3 n = normalize(ro + tp * rd);
        float mu = dot(n, sun);
        float limb = sat(-dot(n, rd));
        vec3 gas = atmosphere(n, turn);
        float shadow = 1.0;
        if (n.y < 0.0) {
            float r = length(n - sun * n.y / sun.y);
            shadow = exp(-ring(r, 0.007) * 3.6);
        }
        vec3 iceLight = frost * (0.0048 + 0.015 * exp(-abs(n.y) * 4.0));
        vec3 reflected = iceLight + 0.006;
        vec3 lambert = solar * (1.58 * pow(max(0.0, mu + 0.045), 0.81) + 0.08 * exp(-10.0 * abs(mu))) * shadow;
        vec3 surface = gas * (lambert + reflected) * (0.54 + 0.46 * pow(limb, 0.26));
        surface += frost * (0.27 * shadow * sat(mu + 0.22) + 0.022) * pow(1.0 - limb, 3.9);
        C = mix(surface, C, smoothstep(1.0 - px, 1.0 + px, impact));
    }
    if (inFront) {
        C += exp(-abs(impact - 1.0) * 118.0) * (0.021 + sat(zenith + 0.05) * 1.4) * mix(frost, solar, 0.32) * pulse;
        C += exp(-abs(impact - 1.0) * 19.0) * sq(sat(zenith + 0.23)) * (0.044 * frost + 0.03 * solar) * pulse;
    }

    if (hitRingPlane && (!inFront || tr < tp || impact > 1.0)) {
        if (radius > 1.04 && radius < 2.82) {
            float lit = mix(0.006, 1.0,
                smoothstep(0.987, 1.013, length(xr - sun * min(0.0, dot(xr, sun)))));
            float den = ring(radius, max(0.00043, footprint));
            float f = 1.0 - exp(-den * 1.14 / max(0.023, abs(rd.y)));
            vec3 mat = mix(vec3(0.672, 0.574, 0.486), vec3(0.72, 0.791, 0.892),
                sat(0.37 + 0.83 * radial(radius, 12.0, footprint) + 0.5 * radial(radius, 173.0, footprint)));
            float contrast = 0.125 + 0.57 * sqrt(den);
            float grain = valueNoise(xr.xz * 551.0);
            vec3 band = mat * (contrast * (lit * solar * pulse + 0.017 * frost) + 0.018 * frost);
            C = mix(C, band * (1.0 + 0.18 * grain), f);
        }
    }

    vec3 satPos = vec3(-1.48 + 0.29 * s, 1.36, 1.25);
    vec3 m = ro - satPos;
    float tm = -dot(m, rd);
    vec3 cm = m + tm * rd;
    float b = length(cm), r = 0.153;
    float aa = max(tm * rayStep, 1e-4);
    if (tm > r && b < r + aa) {
        vec3 mn = normalize(cm - rd * sqrt(max(0.0, r * r - b * b)));
        vec2 mp = vec2(atan(mn.x, mn.z), asin(clamp(mn.y, -1.0, 1.0)));
        float grain = fbm(8.0 * mp) + 0.6 * fbm(31.0 * mp);
        vec3 rough = normalize(mn + 0.11 * vec3(grain, valueNoise(mp * 89.0), fbm(mp * 23.0)));
        float gi = sat(dot(rough, sun));
        float bounce = sat(dot(rough, -normalize(satPos)));
        vec3 rock = vec3(0.61, 0.53, 0.46) * exp2(1.32 * grain) * (gi * solar + 0.13 * bounce * frost + 0.003);
        C = mix(rock, C, smoothstep(r - aa, r + aa, b));
    }

    C = pow(1.0 - exp(-C * 1.53), vec3(0.467));

    // Horizon fog: exactly the haze colour at the horizon, where the far ground stands fully fogged,
    // fading into the sky's own colour over 12 degrees (d.z 0.208).
    float fog = max(exp(-max(d.z, 0.0) * 6.5) * uHorizonBlend, (1.0 - smoothstep(0.0, 0.208, d.z)) * min(uHorizonBlend * 4.0, 1.0));
    C = mix(C, uHazeColor, clamp(fog, 0.0, 1.0));

    fragColor = vec4(C, 1.0);
}
