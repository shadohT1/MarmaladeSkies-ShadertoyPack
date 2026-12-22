// dive_to_cloud.frag
// Original: "Dive to Cloud" by lise (2016-12-18, referred from 4sXGRM)
// Source: https://www.shadertoy.com/view/ll3SWl
// License: CC-BY-NC-SA-4.0 (https://creativecommons.org/licenses/by-nc-sa/4.0/)
// MarmaladeSkies quality 50  (soft clouds: drawn at half the screen resolution, then smoothed)
// MarmaladeSkies haze 233 225 213  (the horizon's average colour: the world's fog fades into it, not the map's)
// Modifications for MarmaladeSkies: wired to the Tribes camera ray (vRay), steps that grow
// with distance and stay smaller than the cloud detail they sample, integer hash, a clear
// bubble around the player, subtle audio reactivity and Tribes horizon fog blending.

vec3 skytop = vec3(0.05, 0.2, 0.5);
vec3 light = normalize(vec3(0.1, 0.35, 0.9));

const float CLOUD_TOP = 10000.0; // the layer spans 0 .. CLOUD_TOP
const float FAR = 48000.0;

mat3 m = mat3(0.00, 1.60, 1.20, -1.60, 0.72, -0.96, -1.20, -0.96, 1.28);

vec4 hash4(uvec4 n) {
    n = (n ^ (n >> 15u)) * 2246822519u;
    n = (n ^ (n >> 13u)) * 3266489917u;
    return vec4(n ^ (n >> 16u)) * 2.32830644e-10;
}

float noise(vec3 x) {
    ivec3 i = ivec3(floor(x));
    vec3 f = smoothstep(0.0, 1.0, fract(x));
    uvec4 xy = uvec4(i.x, i.x + 1, i.x, i.x + 1) * 1597334673u +
               uvec4(i.y, i.y, i.y + 1, i.y + 1) * 3812015801u;
    vec4 n = mix(hash4(xy + uint(i.z) * 2798796415u), hash4(xy + uint(i.z + 1) * 2798796415u), f.z);
    vec2 r = mix(n.xy, n.zw, f.y);
    return mix(r.x, r.y, f.x);
}

// Octaves finer than the march step fade to their average, otherwise they show as bands.
float fbm(vec3 p, float stepSize) {
    float f = 0.5000 * noise(p);
    p = m * p;
    f += 0.2500 * noise(p);
    if (f < 0.28) return f; // clear air: the finer octaves cannot reach the cloud threshold
    p = m * p;
    float w = 1.0 - smoothstep(400.0, 800.0, stepSize);
    f += 0.1666 * (w > 0.0 ? mix(0.5, noise(p), w) : 0.5);
    p = m * p;
    w = 1.0 - smoothstep(200.0, 400.0, stepSize);
    f += 0.0834 * (w > 0.0 ? mix(0.5, noise(p), w) : 0.5);
    return f;
}

vec3 camera(float time) {
    return vec3(5000.0 * sin(0.35 * time), 4800.0 + 1400.0 * sin(0.2 * time), 2600.0 * time);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
    vec3 d = normalize(vRay);
    // Native 360-degree Tribes world ray converted from Z-up to Y-up.
    vec3 fragAt = normalize(vec3(d.x, d.z, -d.y));

    float time = (iTime * 0.45 + uBassTime * 0.18) + 57.5;
    vec3 campos = camera(time);

    vec4 sum = vec4(0.0);
    float depth = 900.0;
    float stepSize = 110.0;
    for (int i = 0; i < 110 && depth < FAR; i++) {
        vec3 ray = campos + fragAt * depth;
        if (ray.y < 0.0 || ray.y > CLOUD_TOP) break; // the camera is always inside the layer
        float alpha = smoothstep(0.53, 0.93, fbm(ray * 0.00036, stepSize));
        // Thin out near the player, at the layer's top and bottom, and far away.
        alpha *= smoothstep(900.0, 4000.0, depth) * (1.0 - smoothstep(FAR * 0.55, FAR, depth)) *
            smoothstep(0.0, 1500.0, ray.y) * smoothstep(0.0, 2500.0, CLOUD_TOP - ray.y);
        if (alpha > 0.001) {
            vec3 localcolor = mix(vec3(1.1, 1.05, 1.0), vec3(0.3, 0.3, 0.2), alpha);
            // Opacity per 200 units of travel, as in the original's fixed step.
            float a = (1.0 - sum.a) * (1.0 - pow(1.0 - min(alpha, 0.99), stepSize / 200.0));
            sum += vec4(localcolor * a, a);
            if (sum.a > 0.98) break;
        }
        depth += stepSize;
        stepSize *= 1.024;
    }

    float alpha = smoothstep(0.7, 1.0, sum.a);
    sum.rgb /= sum.a + 0.0001;

    float sundot = clamp(dot(fragAt, light), 0.0, 1.0);
    float sunPulse = 1.0 + 0.12 * uEnergy + 0.16 * uBeat;
    vec3 col = 0.8 * skytop;
    col += 0.47 * vec3(1.6, 1.4, 1.0) * pow(sundot, 350.0) * sunPulse;
    col += 0.4 * vec3(0.8, 0.9, 1.0) * pow(sundot, 2.0);

    // Clouds in front of the sun darken a little; more than this draws white rims around them.
    sum.rgb -= 0.18 * vec3(0.8, 0.75, 0.7) * pow(sundot, 13.0) * smoothstep(0.3, 1.0, sum.a);
    sum.rgb += 0.2 * vec3(1.3, 1.2, 1.0) * pow(sundot, 5.0) * (1.0 - alpha) * sunPulse;

    col = mix(col, sum.rgb, clamp(sum.a, 0.0, 1.0));

    // Horizon fog: exactly the haze colour at the horizon, where the far ground stands fully fogged,
    // fading into the sky's own colour over 12 degrees (d.z 0.208).
    float fog = max(exp(-max(d.z, 0.0) * 6.5) * uHorizonBlend, (1.0 - smoothstep(0.0, 0.208, d.z)) * min(uHorizonBlend * 4.0, 1.0));
    col = mix(col, uHazeColor, clamp(fog, 0.0, 1.0));

    fragColor = vec4(col, 1.0);
}
