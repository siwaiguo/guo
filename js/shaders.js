export const sceneVertex = `#version 300 es
layout(location=0) in vec3 aPosition;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec2 aTexCoord;

uniform mat4 uModel;
uniform mat4 uView;
uniform mat4 uProjection;
uniform mat4 uLightVP;

out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vTexCoord;
out vec4 vLightSpace;

void main() {
  vec4 world = uModel * vec4(aPosition, 1.0);
  vWorldPos = world.xyz;
  vNormal = mat3(transpose(inverse(uModel))) * aNormal;
  vTexCoord = aTexCoord;
  vLightSpace = uLightVP * world;
  gl_Position = uProjection * uView * world;
}`;

export const sceneFragment = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vTexCoord;
in vec4 vLightSpace;

uniform vec3 uViewPos;
uniform vec3 uDiffuseColor;
uniform vec3 uSpecularColor;
uniform float uAmbientStrength;
uniform float uSpecularStrength;
uniform float uShininess;
uniform bool uAmbientOn;
uniform bool uDiffuseOn;
uniform bool uSpecularOn;
uniform bool uUseTexture;
uniform bool uUseCube;
uniform bool uSelected;
uniform bool uShadowOn;
uniform bool uBlinn;
uniform sampler2D uTexture;
uniform samplerCube uCubeMap;
uniform sampler2D uShadowMap;
uniform vec2 uShadowTexel;
uniform float uShadowBias;

uniform vec3 uDirLightDir;
uniform vec3 uDirLightColor;
uniform vec3 uPointPos;
uniform vec3 uPointColor;
uniform float uPointIntensity;

out vec4 fragColor;

float shadowFactor(vec3 normal, vec3 lightDir) {
  if (!uShadowOn) return 0.0;
  vec3 proj = vLightSpace.xyz / vLightSpace.w;
  proj = proj * 0.5 + 0.5;
  if (proj.z > 1.0 || proj.x < 0.0 || proj.x > 1.0 || proj.y < 0.0 || proj.y > 1.0) return 0.0;
  float bias = max(uShadowBias * (1.0 - dot(normal, lightDir)), uShadowBias * 0.35);
  float blocked = 0.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      float nearest = texture(uShadowMap, proj.xy + vec2(x, y) * uShadowTexel).r;
      blocked += proj.z - bias > nearest ? 1.0 : 0.0;
    }
  }
  return blocked / 9.0;
}

float specularTerm(vec3 n, vec3 l, vec3 v) {
  if (uBlinn) {
    vec3 h = normalize(l + v);
    return pow(max(dot(n, h), 0.0), uShininess);
  }
  vec3 r = reflect(-l, n);
  return pow(max(dot(v, r), 0.0), uShininess);
}

void main() {
  vec3 n = normalize(vNormal);
  vec3 viewDir = normalize(uViewPos - vWorldPos);
  vec3 base = uUseTexture ? texture(uTexture, vTexCoord).rgb * uDiffuseColor : uDiffuseColor;

  vec3 ambient = uAmbientOn ? uAmbientStrength * base : vec3(0.0);

  vec3 dirL = normalize(-uDirLightDir);
  float dirDiff = max(dot(n, dirL), 0.0);
  float shadow = shadowFactor(n, dirL);
  vec3 diffuse = uDiffuseOn ? (1.0 - shadow) * dirDiff * base * uDirLightColor : vec3(0.0);
  vec3 specular = vec3(0.0);
  if (uSpecularOn && dirDiff > 0.0) {
    specular += (1.0 - shadow) * specularTerm(n, dirL, viewDir) * uSpecularStrength * uSpecularColor * uDirLightColor;
  }

  vec3 toPoint = uPointPos - vWorldPos;
  float distanceToPoint = length(toPoint);
  vec3 pointL = normalize(toPoint);
  float attenuation = uPointIntensity / (1.0 + 0.12 * distanceToPoint + 0.055 * distanceToPoint * distanceToPoint);
  float pointDiff = max(dot(n, pointL), 0.0);
  if (uDiffuseOn) diffuse += pointDiff * base * uPointColor * attenuation;
  if (uSpecularOn && pointDiff > 0.0) {
    specular += specularTerm(n, pointL, viewDir) * uSpecularStrength * uSpecularColor * uPointColor * attenuation;
  }

  vec3 color = ambient + diffuse + specular;
  if (uUseCube) {
    vec3 reflected = texture(uCubeMap, reflect(-viewDir, n)).rgb;
    float fresnel = 0.35 + 0.55 * pow(1.0 - max(dot(n, viewDir), 0.0), 3.0);
    color = mix(color, reflected, fresnel);
  }
  if (uSelected) {
    float rim = pow(1.0 - max(dot(n, viewDir), 0.0), 2.0);
    color += vec3(0.18, 0.85, 0.62) * (0.16 + rim * 0.8);
  }
  color = color / (color + vec3(1.0));
  color = pow(color, vec3(1.0 / 2.2));
  fragColor = vec4(color, 1.0);
}`;

export const depthVertex = `#version 300 es
layout(location=0) in vec3 aPosition;
uniform mat4 uModel;
uniform mat4 uLightVP;
void main() { gl_Position = uLightVP * uModel * vec4(aPosition, 1.0); }`;

export const depthFragment = `#version 300 es
precision highp float;
void main() { }`;

export const pickVertex = `#version 300 es
layout(location=0) in vec3 aPosition;
uniform mat4 uModel;
uniform mat4 uView;
uniform mat4 uProjection;
void main() { gl_Position = uProjection * uView * uModel * vec4(aPosition, 1.0); }`;

export const pickFragment = `#version 300 es
precision highp float;
uniform vec3 uIdColor;
out vec4 fragColor;
void main() { fragColor = vec4(uIdColor, 1.0); }`;
