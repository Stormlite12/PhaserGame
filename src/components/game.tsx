"use client";
import { useEffect, useRef } from "react";
import Phaser from "phaser";

const Game: React.FC = () => {
  const gameContainer = useRef<HTMLDivElement>(null);
  const gameInstanceRef = useRef<Phaser.Game | null>(null);

  useEffect(() => {
    if (!gameContainer.current) return;

    // Clean up existing game instance
    if (gameInstanceRef.current) {
      gameInstanceRef.current.destroy(true);
    }

    // Base scene class with common functionality
    class BaseScene extends Phaser.Scene {
      protected player!: Phaser.Physics.Arcade.Sprite;
      protected cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
      protected wasd!: {
        W: Phaser.Input.Keyboard.Key;
        A: Phaser.Input.Keyboard.Key;
        S: Phaser.Input.Keyboard.Key;
        D: Phaser.Input.Keyboard.Key;
      };
      protected cKey!: Phaser.Input.Keyboard.Key;
      protected ground!: Phaser.Physics.Arcade.StaticGroup;
      protected isMoving = false;
      protected isJumping = false;
      protected lastDirection = "right";
      protected isWaving = false;
      protected isTransitioning = false;
      protected playerData: { x?: number; y?: number; direction?: string; sandstormTriggered?: boolean } = {};
      protected sandstorm?: Phaser.GameObjects.Rectangle;
      protected sandstormActive = false;

      constructor(key: string) {
        super({ key });
      }

      init(data?: { x?: number; y?: number; direction?: string; sandstormTriggered?: boolean }) {
        if (data) {
          this.playerData = data;
          this.sandstormActive = data.sandstormTriggered || false;
        }
        this.isTransitioning = false;
      }

      preload() {
        this.loadAssets();
      }

      create() {
        this.createBackground();
        this.createGround();
        this.createPlayer();
        this.createAnimations();
        this.setupPhysics();
        this.setupControls();
        this.createSceneContent();
        
        // Create sandstorm if it was triggered
        if (this.sandstormActive) {
          this.createSandstorm();
        }
        
        // Fade in effect
        this.cameras.main.fadeIn(200, 0, 0, 0);
      }

      protected createSandstorm() {
        // Create a simple rectangle-based sandstorm to avoid texture issues
        this.sandstorm = this.add.rectangle(900, 225, 150, 400, 0xDEB887, 0.8);
        
        // Add physics to sandstorm
        this.physics.add.existing(this.sandstorm);
        (this.sandstorm.body as Phaser.Physics.Arcade.Body).setSize(150, 400);
        
        // Create visual effect with overlapping rectangles
        const sandstormGroup = this.add.group();
        
        // Add multiple layers for depth
        for (let i = 0; i < 5; i++) {
          const layer = this.add.rectangle(
            900 + (i * 10), 
            225, 
            120 + (i * 5), 
            380 + (i * 10), 
            0xDEB887 + (i * 0x111111), 
            0.4 - (i * 0.05)
          );
          sandstormGroup.add(layer);
        }
        
        // Animate the layers
        this.time.addEvent({
          delay: 100,
          callback: () => {
            sandstormGroup.children.entries.forEach((layer, index) => {
              const rect = layer as Phaser.GameObjects.Rectangle;
              rect.rotation += 0.01 + (index * 0.005);
              rect.alpha = 0.3 + Math.sin(this.time.now * 0.01 + index) * 0.2;
            });
          },
          loop: true
        });
        
        // Move sandstorm towards player
        this.tweens.add({
          targets: this.sandstorm,
          x: -100,
          duration: 15000, // 15 seconds to cross screen
          ease: 'Linear'
        });
        
        // Move the visual group with the main sandstorm
        this.tweens.add({
          targets: sandstormGroup.children.entries,
          x: '-=1000',
          duration: 15000,
          ease: 'Linear'
        });
      }

      protected loadAssets() {
        this.load.on('filefailed', (key: string) => {
          if (key === 'alien') {
            this.createFallbackSprite();
          }
        });

        this.load.spritesheet("alien", "/Aliens.png", {
          frameWidth: 256,
          frameHeight: 287,
        });

        this.load.image("background", "/bg.png");
      }

      protected createBackground() {
        const bg = this.add.image(400, 225, "background");
        bg.setDisplaySize(800, 450);
      }

      protected createGround() {
        this.ground = this.physics.add.staticGroup();
        const groundRect = this.add.rectangle(400, 440, 800, 20, 0x00ff00, 0);
        this.physics.add.existing(groundRect, true);
        this.ground.add(groundRect);
      }

      protected createPlayer() {
        const startX = this.playerData.x || 80;
        const startY = this.playerData.y || 350;
        
        this.player = this.physics.add.sprite(startX, startY, "alien");
        this.player.setScale(0.3);
        this.player.setBounce(0.1);
        
        if (this.playerData.direction === 'left') {
          this.player.setFlipX(true);
          this.lastDirection = 'left';
        }
      }

      protected setupPhysics() {
        this.physics.add.collider(this.player, this.ground);
        
        // Add sandstorm collision if it exists
        if (this.sandstorm) {
          this.physics.add.overlap(this.player, this.sandstorm, this.hitBySandstorm, undefined, this);
        }
      }

      protected hitBySandstorm() {
        // Player dies - restart from Screen 1
        this.cameras.main.flash(500, 139, 69, 19); // Orange flash
        this.time.delayedCall(300, () => {
          this.scene.start('Screen1', { x: 80, y: 350, direction: 'right', sandstormTriggered: false });
        });
      }

      protected setupControls() {
        this.cursors = this.input.keyboard!.createCursorKeys();
        this.wasd = {
          W: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.W),
          A: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.A),
          S: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.S),
          D: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.D),
        };
        this.cKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.C);
      }

      protected createSceneContent() {
        // Override in subclasses
      }

      protected checkScreenTransitions() {
        if (this.isTransitioning) return;

        // Check right edge transition
        if (this.player.x >= 780) {
          if (this.scene.key === 'Screen1') {
            this.triggerTransition('Screen2', { x: 70, y: this.player.y, direction: 'right', sandstormTriggered: this.sandstormActive });
          } else if (this.scene.key === 'Screen2') {
            this.triggerTransition('Screen3', { x: 70, y: this.player.y, direction: 'right', sandstormTriggered: this.sandstormActive });
          }
        }
        
        // Check left edge transition
        if (this.player.x <= 20) {
          if (this.scene.key === 'Screen2') {
            this.triggerTransition('Screen1', { x: 730, y: this.player.y, direction: 'left', sandstormTriggered: this.sandstormActive });
          } else if (this.scene.key === 'Screen3') {
            this.triggerTransition('Screen2', { x: 730, y: this.player.y, direction: 'left', sandstormTriggered: this.sandstormActive });
          }
        }
      }

      protected triggerTransition(targetScene: string, playerData: { x?: number; y?: number; direction?: string; sandstormTriggered?: boolean }) {
        this.isTransitioning = true;
        
        this.cameras.main.fadeOut(200, 0, 0, 0);
        this.cameras.main.once('camerafadeoutcomplete', () => {
          this.scene.start(targetScene, playerData);
        });
      }

      update() {
        if (this.isTransitioning) return;
        
        this.handleMovement();
        this.checkScreenTransitions();
        
        // Update sandstorm position to follow player more aggressively
        if (this.sandstorm && this.sandstormActive) {
          const targetX = this.player.x + 100; // Stay close behind player
          this.tweens.killTweensOf(this.sandstorm);
          this.tweens.add({
            targets: this.sandstorm,
            x: targetX,
            duration: 800,
            ease: 'Power2'
          });
        }
      }

      protected handleMovement() {
        const onGround = this.player.body!.touching.down;
        const isMovingNow = 
          this.cursors.left.isDown || 
          this.cursors.right.isDown || 
          this.wasd.A.isDown || 
          this.wasd.D.isDown;

        // Handle horizontal movement
        if ((this.cursors.left.isDown || this.wasd.A.isDown) && !this.isWaving) {
          this.player.setVelocityX(-120);
          if (this.lastDirection !== "left") {
            this.player.setFlipX(true);
            this.lastDirection = "left";
          }
          this.isMoving = true;
          
          if (onGround && this.player.anims.currentAnim?.key !== "walk") {
            this.player.play("walk");
          }
        } else if ((this.cursors.right.isDown || this.wasd.D.isDown) && !this.isWaving) {
          this.player.setVelocityX(120);
          if (this.lastDirection !== "right") {
            this.player.setFlipX(false);
            this.lastDirection = "right";
          }
          this.isMoving = true;
          
          if (onGround && this.player.anims.currentAnim?.key !== "walk") {
            this.player.play("walk");
          }
        } else {
          this.player.setVelocityX(0);
          this.isMoving = false;
          
          if (onGround && !this.isWaving && this.player.anims.currentAnim?.key !== "idle") {
            this.player.play("idle");
          }
        }

        // Handle jumping
        if ((this.cursors.space.isDown || this.wasd.W.isDown) && onGround && !this.isWaving) {
          this.player.setVelocityY(-450);
          this.player.play("jump");
          this.isJumping = true;
        }

        // Handle jump/fall transitions
        if (this.isJumping && this.player.body!.velocity.y > 0) {
          if (this.player.anims.currentAnim?.key !== "fall") {
            this.player.play("fall");
          }
        }

        if (this.isJumping && onGround) {
          this.isJumping = false;
          if (this.isWaving) {
            // Don't change animation if waving
          } else if (this.isMoving) {
            this.player.play("walk");
          } else {
            this.player.play("idle");
          }
        }

        // Handle wave animation
        if (Phaser.Input.Keyboard.JustDown(this.cKey) && onGround && !this.isWaving) {
          this.isWaving = true;
          this.player.play("wave");
          
          this.time.delayedCall(1500, () => {
            this.isWaving = false;
            if (!this.isMoving && onGround) {
              this.player.play("idle");
            } else if (this.isMoving && onGround) {
              this.player.play("walk");
            }
          });
        }

        this.isMoving = isMovingNow;
      }

      protected createAnimations() {
        if (this.textures.exists('alien')) {
          this.createRealAnimations();
        } else {
          this.createFallbackAnimations();
        }
        
        this.player.play("idle");
      }

      protected createRealAnimations() {
        if (this.anims.exists('idle')) return;
        
        this.anims.create({
          key: "idle",
          frames: this.anims.generateFrameNumbers("alien", { start: 0, end: 3 }),
          frameRate: 4,
          repeat: -1,
        });

        this.anims.create({
          key: "walk",
          frames: this.anims.generateFrameNumbers("alien", { start: 4, end: 7 }),
          frameRate: 8,
          repeat: -1,
        });

        this.anims.create({
          key: "jump",
          frames: [{ key: "alien", frame: 2 }],
          frameRate: 1,
        });

        this.anims.create({
          key: "fall",
          frames: [{ key: "alien", frame: 3 }],
          frameRate: 1,
        });

        this.anims.create({
          key: "wave",
          frames: this.anims.generateFrameNumbers("alien", { start: 8, end: 11 }),
          frameRate: 6,
          repeat: 2,
        });
      }

      protected createFallbackSprite() {
        if (this.textures.exists('alien-fallback')) return;
        
        const graphics = this.add.graphics();
        graphics.fillStyle(0x4ECDC4);
        graphics.fillRect(0, 0, 256, 287);
        
        graphics.fillStyle(0xFFFFFF);
        graphics.fillCircle(80, 100, 20);
        graphics.fillCircle(176, 100, 20);
        
        graphics.fillStyle(0x000000);
        graphics.fillCircle(80, 100, 10);
        graphics.fillCircle(176, 100, 10);
        
        graphics.fillStyle(0xF39C12);
        graphics.fillRect(120, 40, 16, 30);
        graphics.fillCircle(128, 35, 15);
        
        graphics.generateTexture('alien-fallback', 256, 287);
        graphics.destroy();

        if (this.player) {
          this.player.setTexture('alien-fallback');
        }
      }

      protected createFallbackAnimations() {
        if (this.anims.exists('idle')) return;
        
        this.anims.create({
          key: "idle",
          frames: [{ key: "alien-fallback", frame: 0 }],
          frameRate: 1,
        });

        this.anims.create({
          key: "walk",
          frames: [{ key: "alien-fallback", frame: 0 }],
          frameRate: 1,
        });

        this.anims.create({
          key: "jump",
          frames: [{ key: "alien-fallback", frame: 0 }],
          frameRate: 1,
        });

        this.anims.create({
          key: "fall",
          frames: [{ key: "alien-fallback", frame: 0 }],
          frameRate: 1,
        });

        this.anims.create({
          key: "wave",
          frames: [{ key: "alien-fallback", frame: 0 }],
          frameRate: 1,
        });
      }
    }

    // Screen 1 - Your original starting screen
    class Screen1 extends BaseScene {
      constructor() {
        super('Screen1');
      }

      protected createSceneContent() {
        // Add indicator for right transition
        this.add.text(720, 200, 'Screen 2 →', { 
          fontSize: '16px', 
          color: '#ffffff',
          backgroundColor: '#000000',
          padding: { x: 8, y: 4 }
        });

        // Scene identifier
        this.add.text(50, 50, 'SCREEN 1', { 
          fontSize: '20px', 
          color: '#ffff00',
          backgroundColor: '#000000',
          padding: { x: 12, y: 6 }
        });

        // Safe zone message if sandstorm was triggered
        if (this.sandstormActive) {
          this.add.text(400, 100, 'SAFE ZONE!', { 
            fontSize: '24px', 
            color: '#00ff00',
            backgroundColor: '#000000',
            padding: { x: 16, y: 8 }
          }).setOrigin(0.5);
          
          // Reset sandstorm after reaching safety
          this.sandstormActive = false;
        }
      }
    }

    // Screen 2 - Right screen with pitfalls and orbs
    class Screen2 extends BaseScene {
      private deathZone!: Phaser.GameObjects.Zone;
      private orbs!: Phaser.Physics.Arcade.Group;
      private orbsCollected = 0;
      private totalOrbs = 0;
      private orbCounterText!: Phaser.GameObjects.Text;

      constructor() {
        super('Screen2');
      }

      protected createGround() {
        // Static physics group for platforms
        this.ground = this.physics.add.staticGroup();

        // LEFT ground chunk
        const leftGround = this.add.rectangle(100, 440, 150, 20, 0x00ff00, 0);
        this.physics.add.existing(leftGround, true);
        this.ground.add(leftGround);

        // MIDDLE ground chunk
        const middleGround = this.add.rectangle(400, 440, 150, 20, 0x00ff00, 0);
        this.physics.add.existing(middleGround, true);
        this.ground.add(middleGround);

        // RIGHT ground chunk
        const rightGround = this.add.rectangle(700, 440, 150, 20, 0x00ff00, 0);
        this.physics.add.existing(rightGround, true);
        this.ground.add(rightGround);

        // Create pit edge sprites programmatically
        this.createPitEdgeSprites();

        // PITFALL 1 - Add depth shadow and edges
        this.createPitfall(250, 175, 325);

        // PITFALL 2 - Add depth shadow and edges  
        this.createPitfall(550, 475, 625);

        this.deathZone = this.add.zone(400, 500, 800, 50);
        this.physics.add.existing(this.deathZone);
        (this.deathZone.body as Phaser.Physics.Arcade.Body)
          .setAllowGravity(false)
          .setImmovable(true);

        this.createOrbs();
      }

      private createOrbs() {
        this.createOrbSprite();
        this.orbs = this.physics.add.group();

        const orbPositions = [
          { x: 100, y: 400 },
          { x: 400, y: 400 },
          { x: 700, y: 400 },
        ];

        orbPositions.forEach((pos, index) => {
          const orb = this.physics.add.sprite(pos.x, pos.y, 'orb');
          orb.setScale(0.5);
          orb.setBounce(0.3);
          orb.setCollideWorldBounds(true);
          this.orbs.add(orb);
        });

        this.totalOrbs = orbPositions.length;

        this.time.addEvent({
          delay: 100,
          callback: () => {
            this.orbs.children.entries.forEach((orb, index) => {
              const orbSprite = orb as Phaser.Physics.Arcade.Sprite;
              orbSprite.rotation += 0.05;
              const floatOffset = Math.sin(this.time.now * 0.005 + index) * 2;
              orbSprite.y = 400 + floatOffset;
            });
          },
          loop: true,
        });
      }

      private createOrbSprite() {
        if (this.textures.exists('orb')) return;

        const graphics = this.add.graphics();
        graphics.fillStyle(0xFFFF00, 0.3);
        graphics.fillCircle(16, 16, 18);
        graphics.fillStyle(0xFFD700);
        graphics.fillCircle(16, 16, 12);
        graphics.fillStyle(0xFFFFFF, 0.8);
        graphics.fillCircle(12, 12, 4);
        graphics.fillStyle(0xFFFFFF);
        graphics.fillCircle(20, 10, 2);
        graphics.generateTexture('orb', 32, 32);
        graphics.destroy();
      }

      private createPitEdgeSprites() {
        if (this.textures.exists('pit-edge-left')) return;

        const leftEdgeGraphics = this.add.graphics();
        leftEdgeGraphics.fillStyle(0x8B4513);
        leftEdgeGraphics.fillRoundedRect(0, 0, 10, 20, 2);
        leftEdgeGraphics.fillStyle(0x654321);
        leftEdgeGraphics.fillRect(8, 0, 2, 20);
        leftEdgeGraphics.generateTexture('pit-edge-left', 10, 20);
        leftEdgeGraphics.destroy();

        const rightEdgeGraphics = this.add.graphics();
        rightEdgeGraphics.fillStyle(0x8B4513);
        rightEdgeGraphics.fillRoundedRect(0, 0, 10, 20, 2);
        rightEdgeGraphics.fillStyle(0x654321);
        rightEdgeGraphics.fillRect(0, 0, 2, 20);
        rightEdgeGraphics.generateTexture('pit-edge-right', 10, 20);
        rightEdgeGraphics.destroy();
      }

      private createPitfall(centerX: number, leftEdgeX: number, rightEdgeX: number) {
        const shadow = this.add.rectangle(centerX, 450, 150, 20, 0x220000, 0.6);
        const deepShadow = this.add.rectangle(centerX, 460, 150, 20, 0x110000, 0.8);
        const pitfall = this.add.rectangle(centerX, 440, 150, 20, 0x000000);

        const leftEdge = this.add.sprite(leftEdgeX, 440, 'pit-edge-left');
        this.physics.add.existing(leftEdge, true);
        this.ground.add(leftEdge);

        const rightEdge = this.add.sprite(rightEdgeX, 440, 'pit-edge-right');
        this.physics.add.existing(rightEdge, true);
        this.ground.add(rightEdge);

        for (let i = 0; i < 3; i++) {
          const debris = this.add.rectangle(
            centerX + (Math.random() - 0.5) * 100, 
            460 + Math.random() * 20, 
            4, 4, 
            0x654321, 
            0.7
          );
        }
      }
      
      protected setupPhysics() {
        super.setupPhysics();
        
        this.physics.add.overlap(this.player, this.deathZone, () => {
          this.player.setPosition(80, 350);
          this.player.setVelocity(0, 0);
        });

        this.physics.add.overlap(this.player, this.orbs, this.collectOrb, undefined, this);
        this.physics.add.collider(this.orbs, this.ground);
      }

      private collectOrb(player: Phaser.GameObjects.GameObject, orb: Phaser.GameObjects.GameObject) {
        orb.destroy();
        this.orbsCollected++;
        this.updateOrbCounter();
        
        if (this.orbsCollected >= this.totalOrbs) {
          this.add.text(400, 200, 'ALL ORBS COLLECTED!', {
            fontSize: '24px',
            color: '#00ff00',
            backgroundColor: '#000000',
            padding: { x: 16, y: 8 }
          }).setOrigin(0.5);
        }
      }

      private updateOrbCounter() {
        if (this.orbCounterText) {
          this.orbCounterText.setText(`⭐ Orbs: ${this.orbsCollected}/${this.totalOrbs}`);
        }
      }

      protected createSceneContent() {
        this.add.text(50, 200, '← Screen 1', { 
          fontSize: '16px', 
          color: '#ffffff',
          backgroundColor: '#000000',
          padding: { x: 8, y: 4 }
        });

        this.add.text(720, 200, 'Screen 3 →', { 
          fontSize: '16px', 
          color: '#ffffff',
          backgroundColor: '#000000',
          padding: { x: 8, y: 4 }
        });

        this.add.text(650, 50, 'SCREEN 2', { 
          fontSize: '20px', 
          color: '#ffff00',
          backgroundColor: '#000000',
          padding: { x: 12, y: 6 }
        });
        
        this.add.text(400, 100, 'WATCH OUT FOR PITFALLS!', { 
          fontSize: '16px', 
          color: '#ff0000',
          backgroundColor: '#000000',
          padding: { x: 8, y: 4 }
        }).setOrigin(0.5);

        this.orbCounterText = this.add.text(20, 20, `⭐ Orbs: ${this.orbsCollected}/${this.totalOrbs}`, {
          fontSize: '18px',
          color: '#ffff00',
          backgroundColor: '#000000',
          padding: { x: 8, y: 4 }
        });
      }
    }

    // Screen 3 - New third screen with single orb that triggers sandstorm
    class Screen3 extends BaseScene {
      private orb!: Phaser.Physics.Arcade.Sprite;
      private orbCollected = false;

      constructor() {
        super('Screen3');
      }

      protected createGround() {
        this.ground = this.physics.add.staticGroup();

        // Simple flat ground for easy escape
        const groundRect = this.add.rectangle(400, 440, 800, 20, 0x00ff00, 0);
        this.physics.add.existing(groundRect, true);
        this.ground.add(groundRect);

        this.createSingleOrb();
      }

      private createSingleOrb() {
        if (this.sandstormActive) return; // Don't create orb if sandstorm already triggered

        this.createOrbSprite();
        
        // Single orb in the center
        this.orb = this.physics.add.sprite(400, 400, 'orb');
        this.orb.setScale(0.8); // Make it bigger and more prominent
        this.orb.setBounce(0.3);
        this.orb.setCollideWorldBounds(true);

        // Special floating animation for the important orb
        this.time.addEvent({
          delay: 100,
          callback: () => {
            if (this.orb && this.orb.active) {
              this.orb.rotation += 0.08;
              const floatOffset = Math.sin(this.time.now * 0.008) * 5;
              this.orb.y = 395 + floatOffset;
              
              // Add glowing effect
              const glowIntensity = Math.sin(this.time.now * 0.01) * 0.3 + 0.7;
              this.orb.setAlpha(glowIntensity);
            }
          },
          loop: true,
        });
      }

      private createOrbSprite() {
        if (this.textures.exists('orb')) return;

        const graphics = this.add.graphics();
        graphics.fillStyle(0xFFFF00, 0.3);
        graphics.fillCircle(16, 16, 18);
        graphics.fillStyle(0xFFD700);
        graphics.fillCircle(16, 16, 12);
        graphics.fillStyle(0xFFFFFF, 0.8);
        graphics.fillCircle(12, 12, 4);
        graphics.fillStyle(0xFFFFFF);
        graphics.fillCircle(20, 10, 2);
        graphics.generateTexture('orb', 32, 32);
        graphics.destroy();
      }

      protected setupPhysics() {
        super.setupPhysics();
        
        if (this.orb && !this.orbCollected) {
          this.physics.add.overlap(this.player, this.orb, this.collectSpecialOrb, undefined, this);
          this.physics.add.collider(this.orb, this.ground);
        }
      }

      private collectSpecialOrb(player: Phaser.GameObjects.GameObject, orb: Phaser.GameObjects.GameObject) {
        if (this.orbCollected) return;
        
        this.orbCollected = true;
        orb.destroy();
        
        // Trigger sandstorm!
        this.sandstormActive = true;
        
        // Show warning message
        const warningText = this.add.text(400, 150, 'SANDSTORM APPROACHING!\nRUN TO SCREEN 1!', {
          fontSize: '20px',
          color: '#ff4444',
          backgroundColor: '#000000',
          padding: { x: 16, y: 8 },
          align: 'center'
        }).setOrigin(0.5);
        
        // Flash warning
        this.tweens.add({
          targets: warningText,
          alpha: { from: 1, to: 0.3 },
          duration: 300,
          yoyo: true,
          repeat: 5
        });
        
        // Create and start the sandstorm after a brief delay
        this.time.delayedCall(2000, () => {
          this.createSandstorm();
        });
      }

      protected createSceneContent() {
        this.add.text(50, 200, '← Screen 2', { 
          fontSize: '16px', 
          color: '#ffffff',
          backgroundColor: '#000000',
          padding: { x: 8, y: 4 }
        });

        this.add.text(650, 50, 'SCREEN 3', { 
          fontSize: '20px', 
          color: '#ffff00',
          backgroundColor: '#000000',
          padding: { x: 12, y: 6 }
        });
        
        if (!this.sandstormActive) {
          this.add.text(400, 100, 'COLLECT THE MYSTERIOUS ORB', { 
            fontSize: '16px', 
            color: '#ffff00',
            backgroundColor: '#000000',
            padding: { x: 8, y: 4 }
          }).setOrigin(0.5);
        } else {
          this.add.text(400, 100, 'ESCAPE THE SANDSTORM!', { 
            fontSize: '20px', 
            color: '#ff0000',
            backgroundColor: '#000000',
            padding: { x: 8, y: 4 }
          }).setOrigin(0.5);
        }
      }
    }

    // Phaser game configuration
    const config: Phaser.Types.Core.GameConfig = {
      type: Phaser.AUTO,
      width: 800,
      height: 450,
      parent: gameContainer.current,
      backgroundColor: '#000000',
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      physics: {
        default: 'arcade',
        arcade: {
          gravity: { y: 800, x: 0 },
          debug: false,
        },
      },
      scene: [Screen1, Screen2, Screen3], // Register all three scenes
    };

    // Create game instance
    gameInstanceRef.current = new Phaser.Game(config);
    
    // Start with Screen1
    gameInstanceRef.current.scene.start('Screen1');

    // Cleanup function
    return () => {
      if (gameInstanceRef.current) {
        gameInstanceRef.current.destroy(true);
        gameInstanceRef.current = null;
      }
    };
  }, []);

  return (
    <div
      ref={gameContainer}
      style={{
        width: "800px",
        height: "450px",
        border: "2px solid #333",
        borderRadius: "8px",
        overflow: "hidden",
        position: "relative",
        margin: "0 auto",
        backgroundColor: "#000",
      }}
    />
  );
};

export default Game;