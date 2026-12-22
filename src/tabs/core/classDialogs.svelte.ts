class ClassDialogs {
  progressionOpen = $state(false);
  progressionClass = $state('');
  levelUpOpen = $state(false);
  levelUpIndex = $state(0);

  showProgression(classId: string) {
    this.progressionClass = classId;
    this.progressionOpen = true;
  }

  showLevelUp(index: number) {
    this.levelUpIndex = index;
    this.levelUpOpen = true;
  }
}

export const classDialogs = new ClassDialogs();
