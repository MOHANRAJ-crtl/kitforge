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
        proportions = {"jersey": [.88, 1.17, 1], "shorts": [1.13, .78, 1]}
        if name in proportions or name in ("polo", "football", "vneck") or name.split("-")[0] in ("short", "long", "tank"):
            for node in self.nodes:
                node["scale"] = proportions.get(name, proportions["jersey"])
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
        hem = -.88+.032*a*a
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
        return (x,y,side*(depth+.24*fold*dome))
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


def waistband(mesh, width, depth, base, height, gathered=0):
    def band(u, v):
        angle = 2 * pi * u
        roll = .004 * sin(pi * v) + gathered * (cos(42 * angle) * sin(pi * v) + .35 * cos(6 * pi * v))
        return (width + roll) * sin(angle), base + height * v, (depth + roll) * cos(angle)

    def inside(u, v):
        x, y, z = band(u, 1)
        return x * (1 - .055 * v), y - height * .7 * v, z * (1 - .055 * v)

    mesh.surface("collar", band, 128, 12)
    mesh.surface("collar", inside, 128, 6)


def match_shorts(mesh):
    """Sewn front and back panels, separate leg hems, gathered waist and cords."""
    from math import exp, sqrt

    rise, width, depth = .46, .392, .23
    for side in (-1, 1):
        for back in (False, True):
            def panel(u, v):
                t = u if (side == 1) != back else 1 - u
                split = max(0, 1 - v / rise)
                inseam = .061 * split ** .68
                opening = .452 - .060 * v
                x = side * (inseam + (opening - inseam) * t)
                blend = min(1, max(0, (v - rise) / .26))
                blend = blend * blend * (3 - 2 * blend)
                leg = sin(pi * t) ** .66
                hips = sqrt(max(0, 1 - t*t))
                profile = leg * (1 - blend) + hips * blend
                fold = .002 * cos(17*t + 6*v + side*.5) * exp(-((v-.56)/.25)**2)
                gathered = 0
                z = (depth - .105*(1-v) + fold + gathered + .014*back*sin(pi*v)) * profile
                y = -.54 + 1.11*v
                return x, y, -z if back else z

            def uv(u, v):
                return ((u + (1 if (side == 1) != back else 0)) / 2, 1 - v)

            mesh.surface("back" if back else "front", lambda u,v: panel(u,.027+.973*v), 44, 55, uv=lambda u,v: uv(u,.027+.973*v))

            def hem(u, v):
                return panel(u,.027*(1-v))

            mesh.surface("hem", hem, 44, 5)

    waistband(mesh, width, depth, .565, .081, gathered=.008)
    for position in (-1, 1):
        def cord(u, v):
            angle = 2*pi*u
            knot = .006 * exp(-((v - .91) / .027)**2)
            radius = .005 + knot
            return position*(.016 + .009*v + .004*sin(pi*v))+radius*cos(angle), .642-(.252 if position == 1 else .222)*v, .234+.016*sin(pi*v)+radius*sin(angle)
        mesh.surface("drawcord", cord, 16, 48)
    return mesh


def court_skirt():
    """A full, flared shell with moulded pleats and a separate waistband and hem."""
    mesh = Garment()
    width, depth = .395, .233
    for back in (False, True):
        def shell(u, v):
            angle = (u - .5)*pi + (pi if back else 0)
            drop = 1-v
            pleat = (sin(11*angle + .54*drop) + .28*sin(22*angle + 1.2*drop)) * .044 * drop**1.25
            flutter = .013 * sin(3*angle + .2) * drop**2
            spread = drop**.91
            x = (width + .243*spread + pleat + flutter)*sin(angle)
            z = (depth + .144*spread + pleat + flutter)*cos(angle)
            y = .437 - 1.006*drop + (.025*sin(11*angle + .54) + .016*cos(2*angle))*drop**2
            return x,y,z

        mesh.surface("back" if back else "front", lambda u,v: shell(u,.022+.978*v), 86, 46, uv=lambda u,v: (u,.978*(1-v)))

        def hem(u, v):
            return shell(u,.022*(1-v))

        mesh.surface("hem", hem, 86, 5)
    waistband(mesh, width, depth, .432, .177)
    return mesh


def bottoms(family, mesh=None):
    """Join the rise at the centre seam and split it into two tapered legs."""
    from math import exp, sqrt
    mesh = mesh or Garment()
    if family == "shorts":
        return match_shorts(mesh)
    long = family == "trousers"
    rise = .72 if long else .50
    for side in (-1,1):
        for back in (False,True):
            def panel(u,v,side=side,back=back):
                t=u if side*(1 if not back else -1)>0 else 1-u
                hip=.35+.076*exp(-((v-.82)/.15)**2)
                inner=.052*(max(0,rise-v)/rise)**.72
                outer=hip if v>=rise else hip-(.094 if long else .018)*(1-v/rise)
                x=side*(inner+(outer-inner)*t)
                pelvic=max(0,min(1,(v-rise)/.13))
                pelvic=pelvic*pelvic*(3-2*pelvic)
                leg=sin(pi*t)**.62
                torso=sqrt(max(0,1-t*t))
                profile=leg*(1-pelvic)+torso*pelvic
                z=(.115+.087*v+.034*exp(-((v-.82)/.13)**2)*back)*profile
                pleat=.012*cos(t*17+side*.5+v*3)*sin(pi*v)
                knee=.014*sin(39*v+6*t)*exp(-((v-.37)/.09)**2)
                ankle=.012*sin(51*v-4*t)*exp(-((v-.10)/.08)**2)
                z+=(pleat+knee+ankle)*profile
                y=(-1.06 if long else -.54)+(1.99 if long else 1.47)*v+.008*cos(t*6)*(1-v)
                return x,y,-z if back else z
            mesh.surface("back" if back else "front",panel,32,48,uv=lambda u,v,side=side,back=back:((u+(1 if (side==1) != back else 0))/2,1-v))
    def band(u,v):
        t=2*pi*u
        return (.351+.006*sin(5*pi*v))*sin(t),.915+.085*v,(.204+.006*sin(5*pi*v))*cos(t)
    mesh.surface("collar",band,80,10)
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

    court_skirt().save("skirt")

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
