struct Uniforms {
    lightViewPosition: vec4f,
    parameters1: vec4f,
    parameters2: vec4f,
    modelViewProjection: mat4x4f,
    modelView: mat4x4f,
    normalMatrix: mat4x4f,
};

@group(0) @binding(0)
var<uniform> uniforms: Uniforms;

struct VSOut {
    @builtin(position)
    position: vec4f,
  @location(0)
    viewPosition: vec3f,
  @location(1)
    normalView: vec3f,
  @location(2)
    color: vec4f,
};

@vertex
fn main_vs(
  @location(0)inputPosition: vec4f,
  @location(1) inputColor: vec4f,
  @location(2) inputNormal: vec4f
) -> VSOut {
    var output: VSOut;

    let positionVector4 = uniforms.modelView * inputPosition;
    output.viewPosition = positionVector4.xyz;

    output.position = uniforms.modelViewProjection * inputPosition;

    let normalVector4 = uniforms.normalMatrix * vec4f(inputNormal.xyz, 0.0);
    output.normalView = normalVector4.xyz;

    output.color = inputColor;

    return output;
}

@fragment
fn main_fs(input: VSOut) -> @location(0) vec4f {

    let Le = uniforms.parameters1.x;
    let La = uniforms.parameters1.y;
    let diffuseCoefficient = uniforms.parameters1.z;
    let specularCoefficient = uniforms.parameters1.w;
    let shininess = uniforms.parameters2.x;

    let n = normalize(input.normalView);

    let lightVector = uniforms.lightViewPosition.xyz - input.viewPosition;
    let distance = max(length(lightVector), 1e-4);
    let l = lightVector / distance;

    let attenuation = 1.0 / (distance * distance);

    let v = normalize(-input.viewPosition);

    let k_d = input.color.xyz * diffuseCoefficient;
    let k_a = k_d;
    let k_s = vec3f(1.0) * specularCoefficient;

    let L_e = vec3f(1.0) * Le;
    let L_a = vec3f(1.0) * La;

    let normalDotLight = max(dot(n, l), 0.0);
    let L_rd = k_d * L_e * normalDotLight * attenuation;

    let L_ra = k_a * L_a;

    var L_rs = vec3f(0.0);
    if normalDotLight > 0.0 {
        let reflectionDirection = reflect(-l, n);
        let specular = pow(max(dot(reflectionDirection, v), 0.0), shininess);
        L_rs = k_s * L_e * specular * attenuation;
    }

    let L_o = L_rd + L_ra + L_rs;
    return vec4f(L_o, 1.0);
}
