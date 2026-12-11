struct Uniforms {
    modelViewProjection: mat4x4<f32>,
};

@group(0) @binding(0) var<uniform> uniforms: Uniforms;
@group(0) @binding(1) var mySampler: sampler;
@group(0) @binding(2) var myTexture: texture_2d<f32>;

const PI: f32 = 3.141592653589793;

struct VSOut {
    @builtin(position)
    position: vec4<f32>,
  @location(0)
    inputNormal: vec3<f32>,
};

@vertex
fn main_vs(@location(0)inputPosition: vec3<f32>) -> VSOut {
    var output: VSOut;

    output.position = uniforms.modelViewProjection * vec4<f32>(inputPosition, 1.0);

    output.inputNormal = inputPosition;

    return output;
}

fn uv_from_normal(n: vec3<f32>) -> vec2<f32> {

    var u = 0.5 + atan2(n.z, n.x) / (2.0 * PI);
    u = u - floor(u);

    let y = clamp(n.y, -1.0, 1.0);
    let v = acos(y) / PI;

    return vec2<f32>(u, v);
}

@fragment
fn main_fs(@location(0)inputNormal: vec3<f32>) -> @location(0) vec4<f32> {

    let n = normalize(inputNormal);

    let textureCoordinates = uv_from_normal(n);
    let textureColor = textureSample(myTexture, mySampler, textureCoordinates).rgb;

    let omega_i = normalize(vec3<f32>(0.2, 0.3, 1.0));
    let L_e = vec3<f32>(1.0);
    let L_a = vec3<f32>(0.12);

    let normalDotLight = max(dot(n, omega_i), 0.0);
    let diffuse = textureColor * L_e * normalDotLight;
    let ambient = textureColor * L_a;

    return vec4<f32>(diffuse + ambient, 1.0);
}
