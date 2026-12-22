// cloud_raymarching.frag
// Original: "Cloud raymarching" by edo_m18 (2019-02-10, cloned from lss3zr)
// Source: https://www.shadertoy.com/view/WslGWl
// License: CC-BY-NC-SA-4.0 (https://creativecommons.org/licenses/by-nc-sa/4.0/)
// MarmaladeSkies quality 50  (soft clouds: drawn at half the screen resolution, then smoothed)
// MarmaladeSkies haze 172 164 247  (the horizon's colour: the world's fog fades into it, not the map's)
// Modifications for MarmaladeSkies: the original's single cloud became a drifting layer of
// separate clouds over the whole sky, marched with the Tribes camera ray (vRay) between two
// shells. Integer hash, one light sample, elevation gradient, audio glow and horizon fog.

const float EARTH = 260.0;  // shell radius: curves the layer down to the horizon
const float BASE = 7.0;     // cloud layer height and thickness
const float THICK = 6.0;
const vec3 SUN = vec3(0.48, 0.36, 0.80);

mat3 m = mat3( 0.00,  0.80,  0.60,
              -0.80,  0.36, -0.48,
              -0.60, -0.48,  0.64);

vec4 hash4(uvec4 n) {
    n = (n ^ (n >> 15u)) * 2246822519u;
    n = (n ^ (n >> 13u)) * 3266489917u;
    return vec4(n ^ (n >> 16u)) * 2.32830644e-10;
}

float noise(vec3 x) {
    ivec3 i = ivec3(floor(x));
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    uvec4 xy = uvec4(i.x, i.x + 1, i.x, i.x + 1) * 1597334673u +
               uvec4(i.y, i.y, i.y + 1, i.y + 1) * 3812015801u;
    vec4 n = mix(hash4(xy + uint(i.z) * 2798796415u), hash4(xy + uint(i.z + 1) * 2798796415u), f.z);
    vec2 r = mix(n.xy, n.zw, f.y);
    return mix(r.x, r.y, f.x);
}

// Density at p, where h is 0 at the bottom of the layer and 1 at the top. Stops as soon as
// the remaining octaves cannot lift it above zero: most of the layer is clear air.
float scene(vec3 p, float h, int octaves) {
    float edge = abs(2.0 * h - 0.75);
    float f = -0.80 - 0.55 * edge * edge * edge;
    if (f < -1.5375) return f;
    f += 0.6 * noise(p * 0.07 + 31.7); // clear gaps between groups
    p *= 0.3;
    float a = 0.5;
    for (int i = 0; i < octaves; i++) {
        if (f + 2.0 * a - 0.0625 <= 0.0) break;
        f += a * noise(p);
        p = m * p * 2.02;
        a *= 0.5;
    }
    return f + max(a - 0.0625, 0.0); // unsampled octaves count as their average
}

float shell(float dz, float h) {
    float b = EARTH * dz;
    return -b + sqrt(b * b + 2.0 * EARTH * h + h * h);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
    vec3 d = normalize(vRay);
    vec3 bg = mix(vec3(0.7, 0.7, 1.0), vec3(0.3, 0.1, 0.8), clamp(d.z * 0.9 + 0.1, 0.0, 1.0));
    vec3 col = bg;

    if (d.z > -0.06) {
        vec3 wind = vec3(0.9, 0.35, 0.0) * (iTime * 0.35 + uMidTime * 0.12);
        const int STEPS = 48;
        float t0 = shell(d.z, BASE), t1 = shell(d.z, BASE + THICK);
        float dt = (t1 - t0) / float(STEPS);
        float T = 1.0;
        vec3 light = vec3(0.0);

        for (int i = 0; i < STEPS; i++) {
            float t = t0 + (float(i) + 0.5) * dt;
            vec3 p = d * t;
            float h = (length(p + vec3(0.0, 0.0, EARTH)) - EARTH - BASE) / THICK;
            p += wind;
            float density = scene(p, h, 4);
            if (density > 0.0) {
                float a = 1.0 - exp(-density * dt * 5.0);
                float toward = scene(p + SUN * 1.1, h + SUN.z * 1.1 / THICK, 2);
                float lit = clamp(0.5 - 2.6 * toward + 0.5 * h, 0.0, 1.0);
                light += T * a * mix(vec3(0.46, 0.38, 0.78), vec3(1.08, 1.02, 1.04), lit);
                T *= 1.0 - a;
                if (T < 0.02) break;
            }
        }
        // Distant clouds sink into the sky color.
        float far = exp(-t0 * 0.018) * smoothstep(-0.06, 0.05, d.z);
        float glow = 1.0 + 0.05 * uEnergy + 0.07 * uBeat;
        col = mix(bg, light * glow + bg * T, far);
    }

    // Horizon fog: exactly the haze colour at the horizon, where the far ground stands fully fogged,
    // fading into the sky's own colour over 12 degrees.
    float el = degrees(asin(clamp(d.z, -1.0, 1.0)));
    float fog = max(exp(-max(d.z, 0.0) * 6.5) * uHorizonBlend, (1.0 - smoothstep(0.0, 12.0, el)) * min(uHorizonBlend * 4.0, 1.0));
    col = mix(col, uHazeColor, clamp(fog, 0.0, 1.0));

    fragColor = vec4(col, 1.0);
}
