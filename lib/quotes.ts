// Kho câu trích dẫn về tiền bạc cho màn hình chờ khi chuyển tab (RouteVeil).
// Mỗi dòng: [bản tiếng Việt, bản tiếng Anh, nguồn]. Nguồn: tên người nói; '' = khuyết danh / lời truyền miệng
// (các câu hay bị gán nhầm cho một người nổi tiếng thì để khuyết danh); '#xxx' = nhãn trong SRC bên dưới.
// Chỉ ghi tên người khi câu được ghi lại trong sách/thư/bài nói của họ hoặc được dẫn rất phổ biến.
import { currentLang } from './i18n';

const SRC: Record<string, [string, string]> = {
  '#vn': ['Tục ngữ Việt Nam', 'Vietnamese proverb'],
  '#pv': ['Tục ngữ', 'Proverb'],
  '#laotzu': ['Lão Tử', 'Lao Tzu'],
  '#confucius': ['Khổng Tử', 'Confucius'],
  '#bible': ['Sách Châm ngôn', 'Book of Proverbs'],
};

type Row = [vi: string, en: string, by: string];
const ROWS: Row[] = [
  // Lời nhắc riêng của ứng dụng
  ['Trước khi tiêu xài, hãy suy nghĩ trong vòng 5 giây để xem việc ấy có xứng đáng không?', 'Before you spend, take 5 seconds to think: is it really worth it?', ''],

  // Tiết kiệm và chi tiêu
  ['Một đồng tiết kiệm được là một đồng kiếm được.', 'A penny saved is a penny earned.', 'Benjamin Franklin'],
  ['Hãy coi chừng những khoản chi nhỏ: một lỗ thủng nhỏ cũng đủ làm chìm cả con tàu lớn.', 'Beware of little expenses; a small leak will sink a great ship.', 'Benjamin Franklin'],
  ['Muốn giàu có, hãy nghĩ đến việc tiết kiệm cũng nhiều như việc kiếm tiền.', 'If you would be wealthy, think of saving as well as of getting.', 'Benjamin Franklin'],
  ['Thà đi ngủ không có bữa tối còn hơn thức dậy với một món nợ.', 'Rather go to bed supperless than rise in debt.', 'Benjamin Franklin'],
  ['Hãy nhớ rằng thời gian là tiền bạc.', 'Remember that time is money.', 'Benjamin Franklin'],
  ['Tiền có bản chất sinh sôi: tiền đẻ ra tiền, và con của nó lại đẻ thêm.', 'Money is of a prolific, generating nature: money can beget money, and its offspring can beget more.', 'Benjamin Franklin'],
  ['Muốn biết giá trị của đồng tiền, cứ thử đi vay mà xem.', 'If you would know the value of money, go and try to borrow some.', 'Benjamin Franklin'],
  ['Đừng bao giờ tiêu tiền khi bạn chưa có nó.', 'Never spend your money before you have it.', 'Thomas Jefferson'],
  ['Đừng mua thứ mình không cần chỉ vì nó rẻ; rồi nó sẽ đắt với bạn.', 'Never buy what you do not want because it is cheap; it will be dear to you.', 'Thomas Jefferson'],
  ['Người ta không nhận ra tiết kiệm là một nguồn thu lớn đến nhường nào.', 'People do not realize what a great revenue thrift is.', 'Cicero'],
  ['Không phải siêng năng, mà chính tiết kiệm mới là nguyên nhân trực tiếp làm vốn tăng lên.', 'Parsimony, and not industry, is the immediate cause of the increase of capital.', 'Adam Smith'],
  ['Thu nhập hằng năm 20 bảng, chi 19 bảng 19 si-linh 6 xu: hạnh phúc. Thu nhập 20 bảng, chi 20 bảng 6 xu: khốn khổ.', 'Annual income twenty pounds, annual expenditure nineteen nineteen and six, result happiness. Annual income twenty pounds, annual expenditure twenty pounds ought and six, result misery.', 'Charles Dickens'],
  ['Giỏi quản lý tiền ít liên quan đến việc bạn thông minh đến đâu, mà liên quan nhiều đến cách bạn hành xử.', 'Doing well with money has a little to do with how smart you are and a lot to do with how you behave.', 'Morgan Housel'],
  ['Tiết kiệm là khoảng cách giữa cái tôi và thu nhập của bạn.', 'Saving is the gap between your ego and your income.', 'Morgan Housel'],
  ['Khoe tiền cho người khác thấy là cách nhanh nhất để có ít tiền hơn.', 'Spending money to show people how much money you have is the fastest way to have less money.', 'Morgan Housel'],
  ['Sự giàu có là thứ bạn không nhìn thấy.', "Wealth is what you don't see.", 'Morgan Housel'],
  ['Làm chủ thời gian của mình là khoản cổ tức cao nhất mà đồng tiền trả cho bạn.', 'Controlling your time is the highest dividend money pays.', 'Morgan Housel'],
  ['Cái giá của một thứ là phần cuộc đời mà ta phải đổi để có được nó.', 'The cost of a thing is the amount of what I will call life which is required to be exchanged for it.', 'Henry David Thoreau'],
  ['Con người giàu theo số lượng những thứ mà họ đủ sức để mặc kệ.', 'A man is rich in proportion to the number of things which he can afford to let alone.', 'Henry David Thoreau'],
  ['Kẻ hoài nghi là người biết giá của mọi thứ mà chẳng biết giá trị của thứ nào.', 'A cynic is a man who knows the price of everything and the value of nothing.', 'Oscar Wilde'],
  ['Đừng vay mượn, cũng đừng cho vay; cho vay thường mất cả tiền lẫn bạn, vay mượn làm cùn lưỡi tiết kiệm.', 'Neither a borrower nor a lender be; for loan oft loses both itself and friend, and borrowing dulls the edge of husbandry.', 'William Shakespeare'],
  ['Học ở trường giúp bạn kiếm sống; tự học giúp bạn làm nên gia tài.', 'Formal education will make you a living; self-education will make you a fortune.', 'Jim Rohn'],
  ['Con người trước, rồi đến tiền bạc, rồi mới đến đồ vật.', 'People first, then money, then things.', 'Suze Orman'],
  ['Tiền không phải điều quan trọng nhất đời, nhưng trên thang “phải có” thì nó gần ngang dưỡng khí.', "Money isn't the most important thing in life, but it's reasonably close to oxygen on the \"gotta have it\" scale.", 'Zig Ziglar'],
  ['Nếu hôm nay bạn sống như không ai khác, mai sau bạn sẽ sống như không ai khác.', 'If you will live like no one else, later you can live like no one else.', 'Dave Ramsey'],
  ['Tài chính cá nhân là 80% hành vi và 20% kiến thức.', 'Personal finance is 80% behavior and 20% head knowledge.', 'Dave Ramsey'],
  ['Điều quan trọng không phải bạn kiếm được bao nhiêu, mà là bạn giữ lại được bao nhiêu.', "It's not how much money you make, but how much money you keep.", 'Robert Kiyosaki'],
  ['Người giàu mua tài sản. Người nghèo chỉ có chi phí. Tầng lớp trung lưu mua những khoản nợ mà họ tưởng là tài sản.', 'The rich buy assets. The poor only have expenses. The middle class buys liabilities they think are assets.', 'Robert Kiyosaki'],
  ['Lạm phát bạo liệt như tên cướp giữa đường, đáng sợ như kẻ cầm súng, và chí mạng như sát thủ.', 'Inflation is as violent as a mugger, as frightening as an armed robber and as deadly as a hit man.', 'Ronald Reagan'],

  // Đầu tư, lãi kép, kiên nhẫn
  ['Giá là thứ bạn bỏ ra. Giá trị là thứ bạn nhận về.', 'Price is what you pay. Value is what you get.', 'Warren Buffett'],
  ['Hãy sợ hãi khi người khác tham lam, và tham lam khi người khác sợ hãi.', 'Be fearful when others are greedy, and greedy when others are fearful.', 'Warren Buffett'],
  ['Quy tắc số 1: không bao giờ để mất tiền. Quy tắc số 2: không bao giờ quên quy tắc số 1.', 'Rule No. 1: never lose money. Rule No. 2: never forget Rule No. 1.', 'Warren Buffett'],
  ['Rủi ro đến từ việc không biết mình đang làm gì.', "Risk comes from not knowing what you're doing.", 'Warren Buffett'],
  ['Mua một công ty tuyệt vời với giá hợp lý tốt hơn nhiều so với một công ty tầm thường với giá hời.', "It's far better to buy a wonderful company at a fair price than a fair company at a wonderful price.", 'Warren Buffett'],
  ['Hôm nay có người ngồi hóng mát dưới bóng cây vì ai đó đã trồng nó từ rất lâu rồi.', 'Someone is sitting in the shade today because someone planted a tree a long time ago.', 'Warren Buffett'],
  ['Chỉ khi thủy triều rút, bạn mới biết ai đang bơi mà không mặc gì.', "Only when the tide goes out do you discover who's been swimming naked.", 'Warren Buffett'],
  ['Khoản đầu tư quan trọng nhất bạn có thể làm là đầu tư vào chính mình.', 'The most important investment you can make is in yourself.', 'Warren Buffett'],
  ['Thị trường chứng khoán là nơi chuyển tiền từ người hấp tấp sang người kiên nhẫn.', 'The stock market is a device for transferring money from the impatient to the patient.', 'Warren Buffett'],
  ['Thời gian nắm giữ ưa thích của chúng tôi là mãi mãi.', 'Our favorite holding period is forever.', 'Warren Buffett'],
  ['Nếu bạn không sẵn lòng giữ một cổ phiếu 10 năm, đừng nghĩ đến chuyện giữ nó 10 phút.', "If you aren't willing to own a stock for 10 years, don't even think about owning it for 10 minutes.", 'Warren Buffett'],
  ['Quy tắc đầu tiên của lãi kép: đừng ngắt quãng nó một cách không cần thiết.', 'The first rule of compounding: never interrupt it unnecessarily.', 'Charlie Munger'],
  ['Món tiền lớn không nằm ở việc mua bán, mà ở việc chờ đợi.', 'The big money is not in the buying and selling, but in the waiting.', 'Charlie Munger'],
  ['Mỗi ngày hãy cố trở nên khôn ngoan hơn lúc thức dậy một chút.', 'Spend each day trying to be a little wiser than you were when you woke up.', 'Charlie Munger'],
  ['Vấn đề lớn nhất của nhà đầu tư, và cũng là kẻ thù tệ nhất của họ, thường chính là bản thân họ.', "The investor's chief problem, and even his worst enemy, is likely to be himself.", 'Benjamin Graham'],
  ['Ngắn hạn, thị trường là cái máy bỏ phiếu; dài hạn, nó là cái cân.', 'In the short run, the market is a voting machine; in the long run, it is a weighing machine.', 'Benjamin Graham'],
  ['Đừng đi tìm cây kim trong đống cỏ khô. Cứ mua cả đống cỏ khô!', "Don't look for the needle in the haystack. Just buy the haystack!", 'John Bogle'],
  ['Thời gian là bạn của bạn; sự bốc đồng là kẻ thù.', 'Time is your friend; impulse is your enemy.', 'John Bogle'],
  ['Phép màu của lãi kép bị nuốt chửng bởi sự bạo ngược của chi phí kép.', 'The miracle of compounding returns is overwhelmed by the tyranny of compounding costs.', 'John Bogle'],
  ['Trong đầu tư, bạn nhận được thứ mà bạn không phải trả tiền.', "In investing, you get what you don't pay for.", 'John Bogle'],
  ['Thị trường chứng khoán là sự xao nhãng khổng lồ khỏi việc đầu tư thực sự.', 'The stock market is a giant distraction to the business of investing.', 'John Bogle'],
  ['Hãy biết mình đang sở hữu gì, và vì sao mình sở hữu nó.', 'Know what you own, and know why you own it.', 'Peter Lynch'],
  ['Bốn từ nguy hiểm nhất trong đầu tư: “Lần này khác rồi”.', 'The four most dangerous words in investing are: "this time it\'s different."', 'John Templeton'],
  ['Thị trường giá lên sinh ra từ bi quan, lớn lên cùng hoài nghi, trưởng thành trong lạc quan và chết trong hưng phấn.', 'Bull markets are born on pessimism, grown on skepticism, mature on optimism and die on euphoria.', 'John Templeton'],
  ['Lúc bi quan nhất là lúc nên mua; lúc lạc quan nhất là lúc nên bán.', 'The time of maximum pessimism is the best time to buy, and the time of maximum optimism is the best time to sell.', 'John Templeton'],
  ['Bạn không thể dự đoán. Bạn có thể chuẩn bị.', "You can't predict. You can prepare.", 'Howard Marks'],
  ['Đa dạng hóa tốt là điều quan trọng nhất để đầu tư tốt.', 'Diversifying well is the most important thing you need to do in order to invest well.', 'Ray Dalio'],
  ['Đa dạng hóa là bữa trưa miễn phí duy nhất trong đầu tư.', 'Diversification is the only free lunch in investing.', 'Harry Markowitz'],
  ['Đừng bao giờ lội qua con sông chỉ vì nó sâu trung bình 1,2 mét.', 'Never cross a river if it is on average four feet deep.', 'Nassim Taleb'],
  ['Của cải, như cái cây, lớn lên từ một hạt giống nhỏ.', 'Wealth, like a tree, grows from a tiny seed.', 'George S. Clason'],
  ['Một phần của mọi thứ bạn kiếm được là của bạn để giữ lại.', 'A part of all you earn is yours to keep.', 'George S. Clason'],
  ['Vàng sẵn lòng đến, và đến ngày một nhiều, với người biết để riêng ít nhất một phần mười thu nhập.', 'Gold cometh gladly and in increasing quantity to any man who will put by not less than one-tenth of his earnings.', 'George S. Clason'],
  ['Hãy tìm sự giàu có, đừng tìm tiền hay địa vị. Giàu có là sở hữu tài sản tự sinh lời khi bạn ngủ.', 'Seek wealth, not money or status. Wealth is having assets that earn while you sleep.', 'Naval Ravikant'],
  ['Bạn sẽ không giàu lên nhờ cho thuê thời gian của mình.', "You're not going to get rich renting out your time.", 'Naval Ravikant'],
  ['Chúng ta là những gì mình làm lặp đi lặp lại. Vì thế, xuất sắc không phải một hành động mà là một thói quen.', 'We are what we repeatedly do. Excellence, then, is not an act but a habit.', 'Will Durant'],
  ['Thói quen là lãi kép của sự hoàn thiện bản thân.', 'Habits are the compound interest of self-improvement.', 'James Clear'],

  // Đủ đầy và giàu có theo cách của người xưa
  ['Nghèo không phải là người có quá ít, mà là người luôn khao khát nhiều hơn.', 'It is not the man who has too little, but the man who craves more, that is poor.', 'Seneca'],
  ['Với người khôn, của cải là đầy tớ; với kẻ dại, nó là ông chủ.', 'Wealth is the slave of a wise man, but the master of a fool.', 'Seneca'],
  ['Với người coi “đủ” là quá ít, thì không gì là đủ.', 'Nothing is enough for the man to whom enough is too little.', 'Epicurus'],
  ['Người biết đủ là người giàu.', 'He who knows he has enough is rich.', '#laotzu'],
  ['Giàu và sang là điều ai cũng muốn; nhưng không đạt được bằng con đường chính đáng thì không nên nhận.', 'Riches and honors are what people desire. If they cannot be obtained in the proper way, they should not be held.', '#confucius'],
  ['Ai là người giàu? Là người vui với phần mình có.', 'Who is rich? One who is happy with his lot.', 'Pirkei Avot'],
  ['Người đi vay là tôi tớ của người cho vay.', 'The borrower is slave to the lender.', '#bible'],

  // Khuyết danh / lời truyền miệng
  ['Lãi kép là kỳ quan thứ tám của thế giới. Ai hiểu nó thì kiếm được nó, ai không hiểu thì phải trả nó.', "Compound interest is the eighth wonder of the world. He who understands it, earns it; he who doesn't, pays it.", ''],
  ['Thị trường có thể phi lý lâu hơn thời gian bạn đủ sức trụ vững.', 'The market can stay irrational longer than you can stay solvent.', ''],
  ['Chúng ta mua thứ mình không cần, bằng số tiền mình không có, để gây ấn tượng với người mình không ưa.', "We buy things we don't need with money we don't have to impress people we don't like.", ''],
  ['Đừng tiết kiệm phần còn lại sau khi tiêu; hãy tiêu phần còn lại sau khi tiết kiệm.', 'Do not save what is left after spending; spend what is left after saving.', ''],
  ['Cái gì đo lường được thì quản lý được.', 'What gets measured gets managed.', ''],
  ['Trên đời không có bữa trưa nào miễn phí.', "There's no such thing as a free lunch.", ''],
  ['Ngân sách là bảo tiền của bạn đi đâu, thay vì tự hỏi nó đã đi đâu.', 'A budget is telling your money where to go instead of wondering where it went.', ''],
  ['Đầu tư vào tri thức luôn sinh lãi cao nhất.', 'An investment in knowledge always pays the best interest.', ''],
  ['Thời điểm tốt nhất để trồng cây là 20 năm trước. Thời điểm tốt thứ nhì là bây giờ.', 'The best time to plant a tree was 20 years ago. The second best time is now.', ''],

  // Tục ngữ nước ngoài
  ['Đừng bỏ tất cả trứng vào một giỏ.', "Don't put all your eggs in one basket.", '#pv'],
  ['Lo từng đồng lẻ, đồng chẵn sẽ tự lo cho mình.', 'Take care of the pennies and the pounds will take care of themselves.', '#pv'],
  ['Không phung phí thì không thiếu thốn.', 'Waste not, want not.', '#pv'],
  ['Kẻ khờ và đồng tiền của hắn sớm muộn cũng chia tay.', 'A fool and his money are soon parted.', '#pv'],
  ['Khôn từng đồng nhỏ, dại cả món lớn.', 'Penny wise, pound foolish.', '#pv'],
  ['Tiền là người đầy tớ tốt nhưng là ông chủ tồi.', 'Money is a good servant but a bad master.', '#pv'],
  ['Chim trong tay đáng giá hơn hai con trên cành.', 'A bird in the hand is worth two in the bush.', '#pv'],
  ['Đừng đếm gà trước khi trứng nở.', "Don't count your chickens before they hatch.", '#pv'],
  ['Mua rẻ, mua hai lần.', 'Buy cheap, buy twice.', '#pv'],
  ['Tiền không mọc trên cây.', "Money doesn't grow on trees.", '#pv'],

  // Tục ngữ, ca dao Việt Nam
  ['Làm khi lành, để dành khi đau.', 'Save while you are well for the days you are ill.', '#vn'],
  ['Liệu cơm gắp mắm.', 'Cut your coat according to your cloth.', '#vn'],
  ['Buôn tàu bán bè không bằng ăn dè hà tiện.', 'Big trading is no match for careful saving.', '#vn'],
  ['Tích tiểu thành đại.', 'Many a little makes a mickle.', '#vn'],
  ['Kiến tha lâu cũng đầy tổ.', 'Carry little by little, and the ant still fills its nest.', '#vn'],
  ['Góp gió thành bão, góp cát thành tháp.', 'Gather enough breezes and you make a storm; gather enough sand and you build a tower.', '#vn'],
  ['Năng nhặt chặt bị.', 'Gather often and the sack fills up.', '#vn'],
  ['Ăn lấy chắc, mặc lấy bền.', 'Choose food that fills and clothes that last.', '#vn'],
  ['Ăn bữa nay, lo bữa mai.', 'Eat today, but plan for tomorrow.', '#vn'],
  ['Cẩn tắc vô ưu.', 'Be prepared and you have nothing to fear.', '#vn'],
  ['Của làm ra để trên gác, của cờ bạc để ngoài sân.', 'Honest earnings are kept upstairs; gambling money is left out in the yard.', '#vn'],
  ['Cờ bạc là bác thằng bần.', 'Gambling is the uncle of poverty.', '#vn'],
  ['Có làm thì mới có ăn.', 'No work, no food.', '#vn'],
  ['Có bột mới gột nên hồ.', "You can't make paste without flour.", '#vn'],
  ['Tiền nào của nấy.', 'You get what you pay for.', '#vn'],
  ['Của bền tại người.', 'Things last when their owner takes care of them.', '#vn'],
  ['Một nghề cho chín, hơn chín nghề.', 'Master one trade rather than dabble in nine.', '#vn'],
  ['Có công mài sắt, có ngày nên kim.', 'With enough grinding, an iron bar becomes a needle.', '#vn'],
  ['Tiền vào nhà khó như gió vào nhà trống.', 'Money comes into a poor house like wind into an empty room.', '#vn'],
];

export interface Quote {
  id: number;
  vi: string;
  en: string;
  /** [tiếng Việt, tiếng Anh] hoặc null nếu khuyết danh. */
  by: [string, string] | null;
}

export const QUOTES: readonly Quote[] = ROWS.map(([vi, en, by], id) => ({
  id, vi, en,
  by: by === '' ? null : by.startsWith('#') ? SRC[by] : [by, by],
}));

export const quoteText = (q: Quote): string => (currentLang() === 'vi' ? q.vi : q.en);
export const quoteBy = (q: Quote): string => (q.by ? q.by[currentLang() === 'vi' ? 0 : 1] : '');

/** Túi xáo trộn: hiện hết các câu rồi mới lặp lại, và không bao giờ hiện cùng một câu hai lần liền. */
let bag: number[] = [];
let last = -1;
export function nextQuote(rand: () => number = Math.random): Quote {
  if (bag.length === 0) {
    bag = QUOTES.map((q) => q.id);
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    // pop() lấy phần tử cuối: nếu trùng câu vừa hiện thì đổi chỗ với phần tử đầu
    if (bag.length > 1 && bag[bag.length - 1] === last) [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
  }
  last = bag.pop() as number;
  return QUOTES[last];
}
