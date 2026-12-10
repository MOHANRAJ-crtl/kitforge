"""Generate original parametric garment models with per-panel texture UVs."""

import json
from math import cos, pi, sin
from pathlib import Path
import struct

ROOT = Path(__file__).resolve().parents[1] / "public" / "models"


class Garment:
    def __init__(self):
        self.data = bytearray()
        self.views = []
        self.accessors = []
        self.meshes = []
        self.nodes = []
        self.placement = None
        self.prefix = ""

    def accessor(self, rows, components):
        flat = [item for row in rows for item in row]
        payload = struct.pack(f"<{len(flat)}f", *flat)
        view = len(self.views)
        self.views.append(
            dict(
                buffer=0,
                byteOffset=len(self.data),
                byteLength=len(payload),
                target=34962,
            )
        )
        self.data.extend(payload)
        limited = dict(
            min=[min(r[i] for r in rows) for i in range(components)],
            max=[max(r[i] for r in rows) for i in range(components)],
        )
        self.accessors.append(
            dict(
                bufferView=view,
                componentType=5126,
                count=len(rows),
                type=f"VEC{components}",
                **limited,
            )
        )
        return len(self.accessors) - 1

    def surface(self, name, fn, nx=32, ny=20, uv=None):
        grid = [[fn(i / nx, j / ny) for i in range(nx + 1)] for j in range(ny + 1)]
        vertices, uvs, normals = [], [], []
        for j in range(ny):
            for i in range(nx):
                for tri in (
                    ((i, j), (i + 1, j), (i, j + 1)),
                    ((i + 1, j), (i + 1, j + 1), (i, j + 1)),
                ):
                    for a, b in tri:
                        vertices.append(grid[b][a])
                        uvs.append(uv(a/nx,b/ny) if uv else (a/nx,1-b/ny))
                        left, right = grid[b][max(a - 1, 0)], grid[b][min(a + 1, nx)]
                        bottom, top = grid[max(b - 1, 0)][a], grid[min(b + 1, ny)][a]
                        du = [right[k] - left[k] for k in range(3)]
                        dv = [top[k] - bottom[k] for k in range(3)]
                        n = [
                            du[1] * dv[2] - du[2] * dv[1],
                            du[2] * dv[0] - du[0] * dv[2],
                            du[0] * dv[1] - du[1] * dv[0],
                        ]
                        length = sum(v * v for v in n) ** 0.5 or 1
                        normals.append(tuple(v / length for v in n))
        node = dict(mesh=len(self.meshes), name=self.prefix + name)
        if self.placement:
            node.update(translation=self.placement, scale=[0.68, 0.68, 0.68])
        self.nodes.append(node)
        self.meshes.append(
            dict(
                primitives=[
                    dict(
                        attributes=dict(
                            POSITION=self.accessor(vertices, 3),
                            NORMAL=self.accessor(normals, 3),
                            TEXCOORD_0=self.accessor(uvs, 2),
                        ),
                        material=0,
                    )
                ]
            )
        )

    def save(self, name):
        obj = dict(
            asset=dict(version="2.0", generator="KITFORGE garment generator"),
            scene=0,
            scenes=[dict(nodes=list(range(len(self.nodes))))],
            nodes=self.nodes,
            meshes=self.meshes,
            buffers=[dict(byteLength=len(self.data))],
            bufferViews=self.views,
            accessors=self.accessors,
            materials=[dict(doubleSided=True)],
        )
        header = json.dumps(obj, separators=(",", ":")).encode()
        header += b" " * (-len(header) % 4)
        output = struct.pack("<4sII", b"glTF", 2, 28 + len(header) + len(self.data))
        output += struct.pack("<I4s", len(header), b"JSON") + header
        output += struct.pack("<I4s", len(self.data), b"BIN\0") + self.data
        (ROOT / f"{name}.glb").write_bytes(output)


def shirt(family, mesh=None, neck_style=None):
    """Sewn front/back panels share the shoulder, armhole, collar and cuff curves."""
    from math import exp, sqrt
    mesh = mesh or Garment()
    neck_style = neck_style or ("polo" if family=="polo" else "crew")
    tank = family in ("sleeveless", "singlet")
    edge = .43 if tank else .35
    def panel(a,v,back=False):
        side = -1 if back else 1
        width = .565 + .022*cos(v*2*pi) + .055*exp(-((v-.77)/.19)**2)
        if tank:
            width -= .14*max(0,(v-.62)/.38)**.7
        if family=="singlet": width -= .065*v**3
        if family=="cycling": width *= .93-.045*sin(pi*v)
        if family=="football": width += .022*sin(pi*v)
        neck = sqrt(max(0,1-(a/edge)**2))
        dip = max(0,1-abs(a)/edge) if neck_style=="v" and not back else neck
        top = .97-.18*abs(a)**1.4 - (.072 if back else .25 if neck_style=="v" else .165)*dip
        hem = -.88+.014*cos(a*7)+.015*a
        if family=="cycling" and back: hem -= .085*(1-a*a)
        y = hem+(top-hem)*v
        x = a*width + .006*sin(v*8)*(1-v)
        dome = sqrt(max(0,1-a*a))
        depth = (.22+.072*exp(-((v-.69)/.22)**2))*dome
        arm = max(0,min(1,(v-.62)/.38))
        depth += .134*sin(pi*arm)**.8*abs(a)**4
        taper=max(0,(v-.87)/.13)
        depth=depth*(1-taper)+.143*neck*taper
        fold=(.013*sin(22*a+v*3)+.008*cos(a*39-v*5))*(1-v)**.7
        fold+=.018*sin(30*v+8*a)*exp(-((v-.68)/.15)**2)*abs(a)**2
        fold+=.015*sin(25*v+8*abs(a))*abs(a)**2*sin(pi*v)
        return (x,y,side*(depth+fold*dome))
    mesh.surface("front",lambda u,v:panel(2*u-1,v),64,50)
    mesh.surface("back",lambda u,v:panel(1-2*u,v,True),64,50)
    def neckline(u,v):
        t=2*pi*u
        x,y,z=panel(edge*sin(t),1,cos(t)<0)
        return x*(1-.12*v),y+(.105 if neck_style=="mandarin" else .032)*v,z*(1-.14*v)
    mesh.surface("collar",neckline,64,5)
    if neck_style=="polo":
        for sign in (-1,1):
            def lapel(u,v,sign=sign):
                x,y,z=neckline(sign*(.012+.26*u),.8)
                return x+sign*(.015+.045*sin(pi*u))*v,y-(.055+.08*(1-u)**1.5)*v,z+(.033+.064*(1-u))*v
            mesh.surface("collar",lapel,24,7)
    for sign,label in ((-1,"left"),(1,"right")):
        def sleeve(u,v,sign=sign):
            t=u*2*pi
            a=(1+sin(t))/2
            x,y,z=panel(sign,.62+.38*a,cos(t)<0)
            length=.66 if family in ("long","hoodie") else .27
            endx=sign*(.59+length*.74+.115*sin(t))
            endy=.49-length*.91+.145*sin(t)
            endz=.154*cos(t)
            roll=.008*sin(t*7+v*2)*sin(pi*v)
            return x+(endx-x)*v+sign*roll,y+(endy-y)*v,z+(endz-z)*v+roll*cos(t)
        if not tank:
            mesh.surface(label+" sleeve",sleeve,52,23)
            mesh.surface("cuff",lambda u,v:sleeve(u,.93+.07*v),52,4)
            def facing(u,v):
                x,y,z=sleeve(u,1)
                return x-sign*.014*v,y+.020*v,z*(1-.05*v)
            mesh.surface("cuff",facing,52,3)
    if family=="hoodie":
        mesh.surface("hood",lambda u,v:(.28*sin((u-.5)*pi*1.5),.89+.35*v,.18*cos((u-.5)*pi*1.5)-.21*v),40,20)
    return mesh


def bottoms(family, mesh=None):
    """Join the rise at the centre seam and split it into two tapered legs."""
    from math import exp, sqrt
    mesh = mesh or Garment()
    long = family == "trousers"
    rise = .73 if long else .50
    waist_width = .355
    waist_depth = .198

    for side in (-1, 1):
        for back in (False, True):
            def panel(u, v, side=side, back=back):
                t = u if side * (1 if not back else -1) > 0 else 1 - u
                length = min(1, v / rise)
                gap = (.078 if long else .052) * (1 - length) ** .78
                thigh = exp(-((v - .62) / .19) ** 2)
                calf = exp(-((v - .24) / .11) ** 2) if long else 0
                outer = .239 + .168 * length + .014 * calf if long else .335 + .061 * length
                if v > rise:
                    waist = (v - rise) / (1 - rise)
                    outer = outer * (1 - waist) + waist_width * waist + .024 * sin(pi * waist)
                x = side * (gap + (outer - gap) * t)
                pelvis = max(0, min(1, (v - rise) / .18))
                pelvis = pelvis * pelvis * (3 - 2 * pelvis)
                profile = sin(pi * t) ** .57 * (1 - pelvis) + sqrt(max(0, 1 - t*t)) * pelvis
                depth = (.091 + .115 * v + .026 * thigh + .012 * calf) * (1 - pelvis) + waist_depth * pelvis
                drape = .009 * cos(t * 19 + v * 4 + side * .46) * sin(pi * v)
                knee = .012 * sin(47 * v + t * 8) * exp(-((v - .39) / .10) ** 2)
                hem = .007 * sin(56 * v - t * 5) * exp(-(v / .095) ** 2)
                bend = .021 * exp(-((v - .39) / .21) ** 2) if long else 0
                z = (depth + drape + knee + hem) * profile
                y = (-1.06 if long else -.54) + (1.99 if long else 1.47) * v
                y += .012 * sin(pi*t) * (1 - v) + .012 * back * pelvis
                return x, y, bend + (-z if back else z)

            def uv(u, v, side=side, back=back):
                return ((u + (1 if (side == 1) != back else 0)) / 2, 1 - v)

            region = "back" if back else "front"
            mesh.surface(region, panel, 40, 64, uv=uv)

            def hem_facing(u, v):
                x, y, z = panel(u, 0)
                centre = side * (.158 if long else .194)
                return x + (centre - x) * .09 * v, y + .028 * v, z * (1 - .09 * v)

            mesh.surface(region, hem_facing, 40, 4, uv=lambda u, v: uv(u, 0))

    def band(u, v):
        angle = 2 * pi * u
        rib = .004 * sin(6 * pi * v) + .003 * sin(angle * 48)
        return (waist_width + rib) * sin(angle), .923 + .083 * v, (waist_depth + rib) * cos(angle)

    def band_facing(u, v):
        x, y, z = band(u, 1)
        return x * (1 - .051 * v), y - .045 * v, z * (1 - .051 * v)

    mesh.surface("collar", band, 112, 12)
    mesh.surface("collar", band_facing, 112, 6)
    return mesh


if __name__ == "__main__":
    ROOT.mkdir(parents=True, exist_ok=True)
    for name in (
        "jersey",
        "polo",
        "sleeveless",
        "long",
        "hoodie",
        "shorts",
        "trousers",
    ):
        (bottoms(name) if name in ("shorts", "trousers") else shirt(name)).save(name)

    for family, top, bottom in (
        ("kit", "jersey", "shorts"),
        ("cricket-kit", "polo", "trousers"),
        ("tracksuit", "long", "trousers"),
    ):
        mesh = Garment()
        mesh.placement = [0, 0.53, 0]
        shirt(top, mesh)
        mesh.placement = [0, -0.55, 0]
        mesh.prefix = "bottom "
        bottoms(bottom, mesh)
        mesh.save(family)

    for cut, family in (("short","jersey"),("long","long"),("tank","sleeveless")):
        for neck in ("crew","v","polo","mandarin"):
            shirt(family,neck_style=neck).save(f"{cut}-{neck}")

    for family, neck in (("vneck","v"),("football","v"),("cycling","mandarin"),("singlet","crew")):
        shirt(family,neck_style=neck).save(family)
