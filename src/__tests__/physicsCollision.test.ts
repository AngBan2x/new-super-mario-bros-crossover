  it('clears the persistent airborne throw pose on landing', () => {
    const state = createTestState('megaman');
    const player = state.player;
    player.onGround = true;
    player.superArmAirThrowPose = true;
    player.superArmThrowTimer = 0;

    updatePlayerPhysics(state, emptyInput(), 1 / 60);

    expect(player.superArmAirThrowPose).toBeUndefined();
  });
