# ARC Raiders Damage Viewer

**[Open the website](https://nixeld.github.io/arc-damage-viewer/)** · [Jump straight to the 3D inspector](https://nixeld.github.io/arc-damage-viewer/viewer.html)

Find weak points, see what’s behind armor and compare 23 weapons across 25 ARC machines.

[![3D inspector showing Rocketeer armor, Ferro damage and ranked targets](assets/images/inspector.png)](https://nixeld.github.io/arc-damage-viewer/viewer.html?arc=rocketeer&weapon=ferro)

## Where should I aim?

1. **Choose an ARC and a weapon.** Drag to rotate the model and scroll or pinch to zoom.
2. **Select a part.** Check its remaining HP, damage per projectile and shots left. Each part type has a symbol and a text label alongside its color.
3. **Look behind the armor.** Click a plate and choose **Hide this layer** to see the next part along your line of sight.
4. **Compare targets.** Sort **Target priority** by highest damage, fastest armor break or fewest shots.

## How to read the numbers

- **HP** tracks the whole ARC. **Part HP** tracks the selected component.
- **Shots left** counts individual projectile hits. A shotgun can land multiple pellets per trigger pull.
- **Body damage** from hits to other parts is uncertain. Check **Apply estimated damage to ARC HP** to deduct the estimate on future shots. Adjust the assumed share under **Body damage estimate**.
- **Hidden parts** may still be covered in the game. The inspector lets you explore what’s inside.

## Credits

Unofficial fan project. ARC Raiders and its game assets belong to Embark Studios.

Models, previews and combat data come from [Teralix42’s ARC Raiders Assets](https://github.com/Teralix42/ArcRaidersAssets). Models were converted and recolored for the viewer, and previews were resized.

[Credits and usage terms](licenses/credits.md) · [Three.js license](licenses/THREE-LICENSE.txt)
