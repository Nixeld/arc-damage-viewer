import * as T from "../vendor/three/three.module.js";

import { OrbitControls } from "../vendor/three/OrbitControls.js";

const $ = id => document.getElementById(id);

const [db, guns] = await Promise.all([ "db", "guns" ].map(n => fetch("data/" + n + ".json").then(r => r.json())));

const stage = $("stage"), machine = $("machine"), gun = $("gun"), strip = $("strip");

const title = s => s.replaceAll("-", " ").replace(/\b\w/g, c => c.toUpperCase());

function picturePicker(select, data, label) {
    const native = CSS.supports("appearance", "base-select") && "HTMLSelectedContentElement" in window;
    select.className = "picturePicker";
    if (native) select.innerHTML = "<button><selectedcontent></selectedcontent></button>";
    for (const key in data) {
        const option = new Option(data[key].name || title(key), key);
        const img = new Image;
        img.src = "assets/thumbs/" + key + ".webp";
        img.alt = "";
        option.prepend(img);
        select.add(option);
    }
    if (native) return;
    const trigger = document.createElement("button");
    const dialog = document.createElement("dialog");
    trigger.className = "picturePicker";
    dialog.className = "pictureMenu";
    dialog.innerHTML = '<form method="dialog"><button>Close</button><h2>Choose ' + label + "</h2></form>";
    select.hidden = true;
    select.after(trigger);
    document.body.append(dialog);
    const rows = Array.from(select.options, (option, i) => {
        const row = document.createElement("button");
        row.append(option.firstChild.cloneNode(), option.text);
        row.onclick = () => {
            dialog.close();
            select.selectedIndex = i;
            select.dispatchEvent(new Event("change", {
                bubbles: true
            }));
        };
        dialog.append(row);
        return row;
    });
    function sync() {
        trigger.replaceChildren(...Array.from(rows[select.selectedIndex].childNodes, n => n.cloneNode()));
        rows.forEach((row, i) => row.classList.toggle("active", i === select.selectedIndex));
    }
    trigger.onclick = () => {
        dialog.showModal();
        rows[select.selectedIndex].focus();
    };
    select.addEventListener("change", sync);
    sync();
}

const params = new URLSearchParams(location.search);

picturePicker(machine, db, "ARC");

picturePicker(gun, guns, "weapon");

for (const [field, select] of [ [ "arc", machine ], [ "weapon", gun ] ]) {
    const key = params.get(field);
    if (key && Array.from(select.options).some(o => o.value === key)) {
        select.value = key;
        select.dispatchEvent(new Event("change"));
    }
}

$("help").onclick = () => document.querySelector("dialog:not(.pictureMenu)").showModal();

const scene = new T.Scene, camera = new T.PerspectiveCamera(34, 1, .01, 100), model = new T.Group;

const renderer = new T.WebGLRenderer({
    alpha: true,
    antialias: true
});

renderer.setPixelRatio(Math.min(2, devicePixelRatio));

const canvas = renderer.domElement;

stage.append(canvas);

const controls = new OrbitControls(camera, canvas);

controls.enableDamping = !matchMedia("(prefers-reduced-motion: reduce)").matches;

controls.minDistance = .35;

controls.maxDistance = 14;

scene.add(model, new T.HemisphereLight(16777215, 9018048, 1.42));

for (const [x, y, z, p] of [ [ 4, 7, 3, 2 ], [ -3, 2, -4, 2.4 ] ]) {
    const l = new T.DirectionalLight(16777215, p);
    l.position.set(x, y, z);
    scene.add(l);
}

function home() {
    controls.target.set(0, 0, 0);
    camera.position.set(1, .51, 1.25).setLength(4.05 / Math.min(1, camera.aspect));
    controls.update();
}

new ResizeObserver(() => {
    const w = stage.clientWidth, h = stage.clientHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    if (!selected) home();
}).observe(stage);

$("home").onclick = home;

for (const id of [ "plus", "minus" ]) $(id).onclick = () => camera.position.sub(controls.target).multiplyScalar(id === "plus" ? .8 : 1.25).add(controls.target);

$("full").onclick = () => document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen();

let current, parts = [], selected, mode = 0, solo = false, hover, frame, version = 0;

const palette = {
    WeakPoint: "#ff922e",
    Critical: "#ff63bc",
    Fragile: "#56ecd8",
    Normal: "#c4ccda",
    Armor: "#508aff",
    Sturdy: "#b493ff",
    Unknown: "#777982"
};

const symbols = {
    WeakPoint: "◆",
    Critical: "★",
    Fragile: "▲",
    Normal: "●",
    Armor: "■",
    Sturdy: "⬟",
    Unknown: "?"
};

const scales = [ null, {
    "≤ 100": "#ff922e",
    "≤ 300": "#52e4cf",
    "≤ 600": "#508aff",
    "> 600": "#be94ff",
    Unknown: "#777982"
}, {
    "1 shot": "#ff922e",
    "2–5": "#52e4cf",
    "6–15": "#508aff",
    "16+": "#be94ff",
    Unknown: "#777982"
} ];

function bucket(p) {
    if (mode === 0) return p.group || "Unknown";
    if (mode === 1) return p.hp == null ? "Unknown" : p.hp <= 100 ? "≤ 100" : p.hp <= 300 ? "≤ 300" : p.hp <= 600 ? "≤ 600" : "> 600";
    const count = hits(p);
    return !Number.isFinite(count) ? "Unknown" : count === 0 ? "Destroyed" : count === 1 ? "1 shot" : count <= 5 ? "2–5" : count <= 15 ? "6–15" : "16+";
}

const {rules: rules, prop: prop} = await fetch("data/effects.json").then(r => r.json());

let applyEstimate = false, usedEstimate = false;

let chains = {}, layers = [], lastShot = "";

const findPart = name => parts.find(p => p.name === name);

function friendly(name) {
    const joint = /^Weakpoint_01_([LR])_0(\d)$/.exec(name);
    if (name === "Frame_01") return "Main body";
    if ([ "Bastion", "Bombardier" ].includes(current.name)) {
        const leg = /^(Upper|Lower)Leg_01_(L|R)_0(\d)$/.exec(name);
        if (leg) return leg[1] + " Leg " + (leg[2] === "L" ? "Left" : "Right") + " " + leg[3];
        if (joint) return (joint[1] === "L" ? "Left" : "Right") + " knee " + joint[2];
        if (name === "Weakpoint_02") return "Rear canister";
        if (/^Insides_0[12]$/.test(name)) return "Rear canister holder";
    }
    if (current.name === "Hydra" && /^Turret_0[123]$/.test(name)) return [ "Top", "Middle", "Bottom" ][Number(name.at(-1)) - 1] + " turret";
    return name.replaceAll("_", " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/\bL\b/g, "Left").replace(/\bR\b/g, "Right");
}

function advice(p) {
    const notes = [];
    if (current.name === "Hydra") {
        const turrets = parts.filter(q => chains[q.name]);
        notes.push("Alternate kill · Destroy all three turrets to take down Hydra. " + turrets.filter(q => left(q) === 0).length + " of 3 down.");
    }
    for (const rule of chains[p.name] || []) {
        if (rule.targets.some(n => direct(findPart(n) || {
            tags: []
        }))) continue;
        const rest = rule.needs.filter(n => n !== p.name && left(findPart(n)) !== 0);
        notes.push("Destroy this part" + rest.map(n => " and " + friendly(n)).join("") + " to also destroy " + rule.targets.map(friendly).join(" and ") + ".");
    }
    if (current.name === "Bastion" && display(p) === "Rear canister") notes.push("Look behind it for the exposed core.");
    return notes.length ? '<div class="hint">' + notes.join(" ") + "</div>" : "";
}

let componentShare = Number($("share").value);

function bodyEstimate(p) {
    const factor = p.group === "Armor" ? prop[gun.value] : 1;
    return direct(p) ? damage(p) : damage(p) * factor * componentShare / 100;
}

function fire(p, d) {
    const before = left(p);
    const next = Math.max(0, Math.round((before - d) * 1e6) / 1e6);
    if (direct(p)) frame = next; else p.left = next;
    lastShot = display(p) + " lost " + fmt(before - next) + " HP.";
    if (applyEstimate && !direct(p)) {
        const amount = Math.min(frame, bodyEstimate(p));
        if (amount > 0) {
            frame = Math.max(0, Math.round((frame - amount) * 1e6) / 1e6);
            usedEstimate = true;
            lastShot += " ARC lost " + fmt(amount) + " HP (estimated).";
        }
    }
    const queue = [ p ], seen = new Set;
    while (queue.length) {
        const q = queue.shift();
        if (seen.has(q) || !q.hp || left(q) == null || left(q) > q.hp * .01) continue;
        seen.add(q);
        for (const rule of chains[q.name] || []) {
            if (!rule.needs.every(n => {
                const a = findPart(n);
                return a?.hp && left(a) != null && left(a) <= a.hp * .01;
            })) continue;
            for (const name of rule.targets) {
                const target = findPart(name);
                if (target && left(target) === 0) continue;
                if (target) {
                    if (direct(target)) frame = 0; else target.left = 0;
                    queue.push(target);
                }
                lastShot += " Also destroyed " + friendly(name) + ".";
            }
        }
    }
    if (!frame) lastShot += " Machine down.";
}

function updateEstimate() {
    const p = selected;
    if (!p) return;
    const factor = p.group === "Armor" ? prop[gun.value] : 1;
    const share = direct(p) ? 100 : componentShare;
    $("share").value = share;
    $("shareLabel").textContent = direct(p) ? "Direct body hit" : "Assumed share reaching the body";
    $("shareValue").textContent = share + "%";
    const value = bodyEstimate(p);
    const unavailable = direct(p) ? "Direct body hit. No estimate needed." : !Number.isFinite(value) || !frame || left(p) === 0 || p.fixed ? "No estimate available." : "";
    if ($("bodyValue")) $("bodyValue").textContent = !applyEstimate ? "Unknown" : unavailable ? "—" : fmt(value) + " est.";
    $("share").disabled = !!unavailable;
    $("share").setAttribute("aria-valuetext", share + "%");
    const armor = p.group === "Armor" ? " × " + fmt(factor) + " armor factor" : "";
    $("estimate").innerHTML = unavailable || `<div><b>${fmt(value)}</b> damage per projectile</div><span>${fmt(damage(p))} damage${armor} × ${share}%</span>`;
}

$("share").oninput = () => {
    componentShare = Number($("share").value);
    updateEstimate();
};

function layerPanel(p) {
    const next = layers.find(q => q !== p && !q.hidden && !(strip.checked && q.group === "Armor"));
    if (!next) return '<p class="note">' + (layers.length ? "No deeper visible part along this shot." : "Click a spot on the model to check what’s behind it.") + "</p>";
    return '<button id="peel">Hide this layer → ' + display(next) + '</button><p class="note">Based on your last click. Rotate and click again to check another angle.</p>';
}

const display = p => friendly(p.name);

const fmt = v => v == null || !isFinite(v) ? "—" : Number(v.toFixed(3)).toLocaleString("en-US");

const direct = p => p.tags.includes("ID.Frame");

const left = p => direct(p) ? frame : p.left;

const damage = p => Number(guns[gun.value][p.group]);

const hits = p => p.fixed || left(p) == null || !damage(p) ? Infinity : Math.ceil(left(p) / damage(p) - 1e-9);

function shotLabel(p) {
    const n = hits(p);
    if (p.fixed) return "Indestructible";
    if (!Number.isFinite(n)) return "Shots unknown";
    return n === 0 ? "Destroyed" : n + (n === 1 ? " shot" : " shots") + " to destroy";
}

const badge = p => '<span style="color:' + palette[p.group || "Unknown"] + '">' + (symbols[p.group] || "?") + " " + (p.group === "WeakPoint" ? "Weak point" : p.group || "Unknown") + "</span>";

function paint() {
    const colors = scales[mode] || palette;
    $("legend").innerHTML = Object.entries(colors).filter(([k]) => parts.some(p => bucket(p) === k)).map(([k, c]) => '<span><b style="color:' + c + '">' + (symbols[k] || "■") + "</b> " + k + "</span>").join("");
    for (const p of parts) {
        const m = p.mesh;
        m.visible = solo ? p === selected : !p.hidden && !(strip.checked && p.group === "Armor");
        m.material.color.set(left(p) === 0 ? "#333640" : colors[bucket(p)]);
        m.material.emissive.set(p === hover ? "#66757c" : p === selected ? "#343434" : "#000000");
        m.children[0].visible = p === selected || p === hover;
    }
}

function select(p, path = []) {
    layers = path;
    solo = false;
    selected = p;
    p.hidden = false;
    if (p.group === "Armor") strip.checked = false;
    render();
}

function render() {
    if (!selected) return;
    paint();
    const p = selected, d = damage(p), base = Number(guns[gun.value].Normal);
    $("frame").textContent = fmt(frame);
    $("hpLabel").textContent = usedEstimate ? "Est. HP" : "HP";
    $("factor").textContent = fmt(prop[gun.value]) + "×";
    $("result").textContent = lastShot;
    $("base").innerHTML = "Base damage / projectile <b>" + fmt(base) + "</b>";
    $("details").innerHTML = `\n <div class="pair" style="margin-top:0"><small>Selected part</small>${badge(p)}</div>\n <h2>${display(p)}</h2>\n <div class="pair">Part HP <b>${p.fixed ? "Indestructible" : fmt(left(p)) + " / " + fmt(p.hp)}</b></div>\n ${p.hp ? '<meter max="' + p.hp + '" value="' + left(p) + '"></meter>' : ""}\n <div class="stats"><div><small>${direct(p) ? "Body" : p.group === "Armor" ? "Armor" : "Part"} damage</small><b style="color:var(--mint)">${fmt(d)}</b></div><div><small>Shots left</small><b>${fmt(hits(p))}</b></div></div>\n <div class="pair">Vs. normal hit <b>${fmt(d / base)}×</b></div>\n ${direct(p) ? "" : '<div class="pair">Damage to main body <b id="bodyValue">Unknown</b></div>'}\n ${advice(p)}\n <div class="pair">Underneath <b>${layers[1] ? display(layers[1]) : layers.length ? "No part detected" : "Pick a spot"}</b></div>\n <label class="apply"><input type="checkbox" id="applyEstimate" ${applyEstimate ? "checked" : ""}>Apply estimated damage to ARC HP</label>
 <div class="estimateHelp" id="estimateHelp" ${applyEstimate ? "" : "hidden"}>Experimental · <a href="#experiment" id="adjust">Adjust assumed share</a></div>
 <button id="fire" ${!frame || !isFinite(hits(p)) || !hits(p) ? "disabled" : ""}>◎　${!frame ? "Machine down" : left(p) === 0 ? "Destroyed" : "Fire 1 projectile"}</button>\n <div class="actions"><button id="solo">${solo ? "Show all" : "Isolate"}</button><button id="hide">${p.hidden ? "Reveal part" : "Hide part"}</button></div>\n ${layerPanel(p)}`;
    updateEstimate();
    $("applyEstimate").onchange = e => {
        applyEstimate = e.target.checked;
        $("estimateHelp").hidden = !applyEstimate;
        $("experiment").open = applyEstimate;
        updateEstimate();
    };
    $("adjust").onclick = () => { $("experiment").open = true; };
    if ($("peel")) $("peel").onclick = () => {
        const next = layers.find(q => q !== p && !q.hidden && !(strip.checked && q.group === "Armor"));
        p.hidden = true;
        select(next, layers.slice(layers.indexOf(next)));
    };
    $("fire").onclick = () => {
        fire(p, d);
        render();
        $("fire").focus({
            preventScroll: true
        });
    };
    $("solo").onclick = () => {
        layers = [];
        solo = !solo;
        p.hidden = false;
        render();
    };
    $("hide").onclick = () => {
        layers = [];
        solo = false;
        p.hidden = !p.hidden;
        render();
    };
    const sort = $("sort").selectedIndex;
    const ranked = parts.filter(q => sort !== 1 || q.group === "Armor").sort((a, b) => Number(!hits(a)) - Number(!hits(b)) || !sort && (damage(b) || 0) - (damage(a) || 0) || hits(a) - hits(b));
    $("rows").innerHTML = '<div class="row"><small>Part</small><small>Type</small><small>HP</small><small>Damage</small><small>Shots</small></div>' + ranked.map(q => `<button class="row ${q === p ? "active" : ""}"><span>${display(q)}</span>${badge(q)}<span>${fmt(left(q))}</span><b>${fmt(damage(q))}</b><span>${fmt(hits(q))}</span></button>`).join("") + (ranked.length ? "" : "<p>　No armor listed</p>");
    document.querySelectorAll("button.row").forEach((el, i) => el.onclick = () => select(ranked[i]));
}

function reset() {
    if (!current) return;
    lastShot = "";
    layers = [];
    usedEstimate = false;
    frame = current.hp;
    solo = false;
    strip.checked = false;
    parts.forEach(p => {
        p.left = p.hp;
        p.hidden = false;
    });
    render();
}

$("reset").onclick = reset;

strip.onchange = () => {
    layers = [];
    solo = false;
    render();
};

gun.onchange = $("sort").onchange = render;

document.querySelectorAll("#modes button").forEach((el, i) => el.onclick = () => {
    mode = i;
    document.querySelector("#modes .active").classList.remove("active");
    el.classList.add("active");
    paint();
});

async function load() {
    const request = ++version, key = machine.value;
    $("status").textContent = "Loading geometry…";
    try {
        const res = await fetch("assets/models/" + key + ".bin");
        if (!res.ok) throw Error(res.status);
        const data = await res.arrayBuffer();
        if (request !== version) return;
        model.traverse(o => {
            o.geometry?.dispose();
            o.material?.dispose();
        });
        model.clear();
        model.scale.setScalar(1);
        model.position.setScalar(0);
        chains = rules[key];
        current = db[key];
        parts = current.parts;
        hover = null;
        let offset = 0;
        for (const p of parts) {
            const g = new T.BufferGeometry;
            g.setAttribute("position", new T.BufferAttribute(new Float32Array(data, offset, p.v * 3), 3));
            offset += 12 * p.v;
            g.setIndex(new T.BufferAttribute(new Uint32Array(data, offset, p.i), 1));
            offset += 4 * p.i;
            g.computeVertexNormals();
            const mesh = new T.Mesh(g, new T.MeshStandardMaterial({
                side: T.DoubleSide,
                roughness: .65,
                metalness: .25
            }));
            const lines = new T.LineSegments(new T.EdgesGeometry(g, 35), new T.LineBasicMaterial({
                color: 16777215,
                transparent: true,
                opacity: .74
            }));
            mesh.add(lines);
            mesh.userData.part = p;
            p.mesh = mesh;
            model.add(mesh);
        }
        model.rotation.x = -Math.PI / 2;
        const box = (new T.Box3).setFromObject(model), s = 2 / Math.max(...box.getSize(new T.Vector3).toArray());
        model.scale.setScalar(s);
        model.position.copy(box.getCenter(new T.Vector3)).multiplyScalar(-s);
        selected = parts.find(p => p.group === "WeakPoint") || parts.find(p => p.group === "Armor") || parts[0];
        home();
        reset();
        $("status").textContent = "";
    } catch (e) {
        $("status").textContent = "Model unavailable";
        console.error(e);
    }
}

machine.onchange = load;

const ray = new T.Raycaster, tip = $("tip");

function pick(e) {
    ray.setFromCamera(new T.Vector2(e.offsetX / canvas.clientWidth * 2 - 1, 1 - e.offsetY / canvas.clientHeight * 2), camera);
    const intersections = ray.intersectObjects(model.children.filter(m => m.visible), false);
    return [ ...new Set(intersections.map(hit => hit.object.userData.part)) ];
}

let start;

canvas.onpointerdown = e => start = [ e.clientX, e.clientY ];

canvas.onclick = e => {
    if (start && Math.hypot(e.clientX - start[0], e.clientY - start[1]) < 5) {
        const path = pick(e);
        if (path.length) select(path[0], path);
    }
};

canvas.onpointermove = e => {
    const [p, under] = e.buttons ? [] : pick(e);
    if (hover !== p) {
        hover = p;
        paint();
    }
    tip.style.display = p ? "block" : "none";
    if (p) {
        tip.innerHTML = display(p) + " · " + badge(p) + "<br>" + fmt(left(p)) + " HP　" + fmt(damage(p)) + " DMG<br><b>" + shotLabel(p) + "</b><br>Underneath · " + (under ? display(under) : "No part detected");
        tip.style.left = Math.max(0, Math.min(e.offsetX + 14, stage.clientWidth - tip.offsetWidth)) + "px";
        tip.style.top = Math.max(0, e.offsetY - tip.offsetHeight - 10) + "px";
    }
};

canvas.onpointerleave = () => {
    tip.style.display = "none";
    hover = null;
    paint();
};

const marker = document.createElement("div");

marker.id = "marker";

stage.append(marker);

const center = new T.Vector3;

renderer.setAnimationLoop(() => {
    controls.update();
    renderer.render(scene, camera);
    const mesh = selected?.mesh;
    if (mesh?.visible) {
        mesh.geometry.boundingSphere || mesh.geometry.computeBoundingSphere();
        center.copy(mesh.geometry.boundingSphere.center).applyMatrix4(mesh.matrixWorld).project(camera);
        marker.style.left = (center.x + 1) * 50 + "%";
        marker.style.top = (1 - center.y) * 50 + "%";
    }
    marker.style.display = mesh?.visible && Math.abs(center.z) < 1 ? "grid" : "none";
});

load();