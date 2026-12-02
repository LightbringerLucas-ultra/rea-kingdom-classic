(() => {
  'use strict';

  // Coordinates match the art renderer's 40 units per world unit, before pixel scaling.
  const masks=new Image();
  masks.src='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAKAAAADgCAYAAACEl21BAAAEfklEQVR42u3dQZLkIAwFUUlR978ys56InsVEly1ALy/QNkp/AabcGRErMJns/ONl/EFAEBAgIAgIEBAEBN7gE/a8fsLeKAFbN1qTjATcZXefjOaA27xaSspIwG45UhpKwB2SSRoSsF0EEg4XMF0DARWehOMETNdEQIUmoUUICChhpOAIAdO1EhAgIAiopWnDEhAEBK4X8ORWpg1LQBAQICAICBAQBAQICAKCgIYABIxrPxTkx+sSEAQEDhfwxFam/UpAEBC4RMDlWgmosOTTgkFACSP9Rifgck0EVHDyjZ8DLtdAwMkCkI+AbSKQL/yfkJ+ESOJJwFvTkHwS8L9FSdIR8DQZSUdALdQcECAgCAgQEAQECAgCAuEj2nHQvqFxNjBbblAnAcmmJm7WK7ip9UnSqZWbIt3YuiXp1NDFE29sLZN4RHSxxBtb2yQeEcO7YPJNHcM0aNJQApJv7NimwZGGEpB8Y8c8DQI6PSjyobMWRT501qTIh87aFPnQWaMkHjr9KPKhs3ZFPnTWsMiHzloW+dBZU5/mQNz2Llj6ScE2AclHwjYByUfCNgHJR8I2AclHwvB/QuKYV1geWP/Gqn08fTjpCwKuiwZtNQw+CYcKmF+6tzR/7hPQBx9tX31lfEvr8FB0PkwfRd76+pZ3wdKvW8y8OQXLvM89dEroOJY0PKIFa714JAUlILZPwGXu5J6eSsGy9YKdE9DcD4+mYEk/97drAi5bFXg6BT8SAZ18iHf8va8bC7gI5xdrb9SvpJ0Fiq/kk2/seNUBEU6+i09/excMLRhzu0dt3H5tKg9YpUtAaMHwD6t3XP06iTOgDUtAaMGY24YJCAJCNC9tw2mZjhpLQPNBLVj6mQOSDzH9SD7xBs79i3xE7BbQKy+0rcjLUwgtGASEeSABIQGBaQJahRMQ4XACASEBtWGMTcBFRAJKQ/M/c0DMedDL4JCPgDAHBAgIAgJvC7jjgVCHVGfgd8HQgkFA7Rfhd8HKEeM2+bVgbCGg9EFLx/NlBGjB8Hk2wJF8zBbQPCxsw7w9DfCbEPJpwdCCd2rDUvDucU2/CSGfFkxC4/gvAa2G7xFv7b4JXp5e4oXjWJj6sNYB7wulYNz7Drq0FelnFUxEsXjwk2XVvn+d8uZXcYt8ce1xrFQEPNmhHEaQftsvQqSg+31sfi4BccQ2jJWm9Htkd0ICku+YjehUHHzblbpw0/dmCa97MfC5uFCnPiw56aFKKfPXOKyX0n7x6feDvMxljN1vx8qB1PdauQXSA0/4Mk6E+41H6cn+6lgtIRa+jNB0GFaLbZxkr8HjtvizxypPApCvtQU7sEC+9jkgCcnXvgghIfmsghGjfxcsBaVfewKSkHztLZiE5GufA5KQfNvIYbOaeK2rYGlIvvZtGBKSr30fkITka9+IJqFP3G0jgcXJ0Pr7h9XkcxHS0D+sNkDkc0HScF6dy8CRz8VJw7G1TV+IIp6LJeLYWqZv5hHPxZNxbN3S10TVyk2RcWx90lfm1cTNzpVy/PgT8B0xjfM/+APjEcypKxivYwAAAABJRU5ErkJggg==';

  function opening(age, delay) {
    const left = 1 - Math.min(1, Math.max(0, (age - delay) / 0.8));
    return 1 - left * left;
  }

  function cover(g, hole, scale, angle, opacity) {
    if (opacity <= 0) return;
    const w = hole ? 128 : 160, h = hole ? 64 : 160;
    const zoom = scale * 40 / 32;
    g.save();
    g.rotate(angle);
    g.globalAlpha *= opacity;
    g.drawImage(masks, 0, hole ? 0 : 64, w, h, -w * zoom / 2, -h * zoom / 2, w * zoom, h * zoom);
    g.restore();
  }

  function closingOpacity(age, delay, duration) {
    return (1 - Math.min(1, Math.max(0, (age - delay) / duration))) ** 2;
  }

  function draw(g, travel, cam, ground, closing = 0, dt = 1/30) {
    const age = Math.max(0, 15 - (travel.remaining ?? 15));
    if (!masks.complete || !masks.naturalWidth || age <= 0 || !Number.isFinite(travel.cursorX)) return;
    if (closing >= 1.6) return;
    // Transform tweens receive the opening update before the cursor countdown advances.
    const tweenAge = age + Math.min(1/15, Math.max(0, dt));
    const initialSize = 1 + Math.max(0, 1 - tweenAge / 0.5) ** 2;
    const size = 2 - (2 - initialSize) * closingOpacity(closing, 0, 1.5);
    g.save();
    g.translate(travel.cursorX - cam, ground - 45);
    g.scale(size, size);
    g.imageSmoothingEnabled = false;
    cover(g, true, 5, 0, opening(tweenAge, 0) * closingOpacity(closing, 0, 0.4));
    cover(g, false, 1.6, age * 15 * Math.PI / 180, opening(tweenAge, 0.4) * closingOpacity(closing, 0, 0.8));
    cover(g, false, 1.3, age * 25 * Math.PI / 180, 0.297 * opening(tweenAge, 0.8) * closingOpacity(closing, 0.4, 0.8));
    cover(g, false, 1, age * 35 * Math.PI / 180, 0.297 * opening(tweenAge, 1.2) * closingOpacity(closing, 0.8, 0.8));
    g.restore();
  }

  globalThis.drawTravelAperture = draw;
})();
