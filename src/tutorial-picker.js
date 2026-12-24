import { guideChapters, chapterTopics } from './tutorial-model.js';
import { esc } from './utils.js';

export function tutorialChapterPicker(accountPanel=false) {
  const buttons=guideChapters.map((name,index)=>{
    const action=accountPanel?'accountStartTutorial(this,'+index+')':'replayTutorial('+index+')';
    return '<button type="button" class="bt" data-practice-chapter="'+index+'" onclick="'+action+'">'+
      '<span class="tutorial-number">'+(index+1)+'</span><span><strong>'+esc(name)+'</strong>'+
      '<small class="mu">'+esc(chapterTopics[index])+'</small></span></button>';
  });
  return '<details class="tutorial-chapters" data-detail-key="settings:tutorial"><summary>Choose a chapter</summary>'+
    '<div class="tutorial-chapter-list">'+buttons.join('')+'</div></details>';
}
