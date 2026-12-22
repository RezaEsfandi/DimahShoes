"""Single source for the demo catalogue: writes backend/products/demo_catalog.json.

The same file drives the artwork renderer (artwork/render.mjs) and the Django
seed command, so a colour, its photo and its stock rows can never drift apart.
"""
import json
from pathlib import Path

COLORS = {
    'مشکی': '#26201f', 'سفید': '#f4f2ec', 'زرشکی': '#7a1f2e', 'اناری': '#a3233a', 'سرمه‌ای': '#23344f',
    'یشمی': '#2f5d4a', 'عسلی': '#c0762f', 'قهوه‌ای': '#5b2f22', 'آبی یخی': '#b7cfdc', 'گلبهی': '#e8b7a9',
    'شیری': '#eadfca', 'زیتونی': '#4c5638', 'طوسی': '#8a9094', 'گندمی': '#c78a3f',
}
K, W, Z, A, N, Y, H, B, I, G, C, O, T, D = COLORS.values()
DARK_SOLE = '#2a171c'

# slug, name, one line shown when the category opens on the home page
CATEGORIES = [
    {'slug': 'women', 'name': 'زنانه', 'children': [
        ('women-sneakers', 'کتانی زنانه', 'سبک و نرم، برای روزی که زیاد راه می‌روید.'),
        ('women-heels', 'پاشنه‌دار', 'پاشنهٔ محکم و قالبی که پا در آن سُر نمی‌خورد.'),
        ('women-flats', 'تخت و لوفر', 'مرتب برای اداره، راحت تا آخر روز.'),
        ('women-boots', 'بوت و نیم‌بوت زنانه', 'از ساق کوتاه تا زیر زانو.'),
        ('women-sandals', 'صندل زنانه', 'بندهای باز و زیرهٔ نرم برای هوای گرم.'),
        ('women-giveh', 'گیوه زنانه', 'رویهٔ بافته‌ای که پا را خنک نگه می‌دارد.')]},
    {'slug': 'men', 'name': 'مردانه', 'children': [
        ('men-sneakers', 'کتانی مردانه', 'برای پیاده‌روی و شلوار جین.'),
        ('men-formal', 'رسمی', 'آکسفورد و دربی، برای کت‌وشلوار.'),
        ('men-loafers', 'کالج', 'بدون بند؛ بپوشید و راه بیفتید.'),
        ('men-boots', 'بوت مردانه', 'زیرهٔ درشت برای باران و سرما.'),
        ('men-sandals', 'صندل مردانه', 'بند پهن و کفی گود برای تابستان.'),
        ('men-giveh', 'گیوه مردانه', 'دست‌بافت، سبک و خنک.')]},
]


def p(slug, name, category, art, price, short, body, specs, colors, was=None, featured=False):
    return {'slug': slug, 'name': name, 'category': category, 'art': art, 'price': price, 'was': was,
            'featured': featured, 'short': short, 'description': body, 'specs': specs,
            'colors': [{'name': n, 'paint': paint} for n, paint in colors]}


def spec(upper, sole, lining, fit, heel=None):
    data = {'رویه': upper, 'زیره': sole, 'آستر': lining}
    if heel:
        data['ارتفاع پاشنه'] = heel
    data['قالب'] = fit
    return data


TRUE = 'اندازه است؛ شماره همیشگی‌تان را بردارید'
SNUG = 'کمی جمع است؛ اگر پای پهن دارید یک شماره بزرگ‌تر'
WIDE = 'پنجهٔ پهن دارد؛ برای پای کشیده یک شماره کوچک‌تر'

PRODUCTS = [
    p('toska', 'کتانی توسکا', 'women-sneakers', 'court', 2890000, 'کتانی چرم سفید با پشت‌پاشنهٔ رنگی',
      'یک کتانی ساده که با شلوار جین و مانتوی اداری هر دو جور درمی‌آید. رویه از چرم صاف است و با دستمال نم‌دار تمیز می‌شود. کفی از جایش درمی‌آید تا اگر کفی طبی دارید، جایگزینش کنید.',
      spec('چرم گاوی صاف', 'کائوچوی دوخته‌شده', 'پارچهٔ نخی', TRUE),
      [('یشمی', dict(main=W, second=W, accent=Y, sole=W, outsole='#d9a24a')), ('اناری', dict(main=W, second=W, accent=A, sole=W, outsole='#d9a24a'))], featured=True),
    p('nasim', 'کفش پیاده‌روی نسیم', 'women-sneakers', 'runner', 3450000, 'رویهٔ مشبک سبک، زیرهٔ ضخیم و نرم',
      'برای روزهایی که زیاد راه می‌روید. زیرهٔ ضخیم ضربهٔ قدم را می‌گیرد و رویهٔ مشبک نمی‌گذارد پا عرق کند. حلقهٔ پشت پاشنه پوشیدنش را راحت می‌کند.',
      spec('پارچهٔ مشبک و جیر', 'فوم EVA با لایهٔ لاستیکی', 'پارچهٔ تنفسی', SNUG),
      [('آبی یخی', dict(main=I, second='#eef2f3', accent=Z, sole='#f5f2ea', outsole='#d9a24a')), ('گلبهی', dict(main=G, second='#f6e6df', accent=N, sole='#f5f2ea', outsole=N, lace='#ffffff'))], was=3980000),
    p('alaleh', 'کتانی ساق‌دار آلاله', 'women-sneakers', 'hightop', 2290000, 'کرباس محکم، ساق تا روی قوزک',
      'ساق بلند کرباسی با پنجهٔ لاستیکی. اولش کمی خشک است و بعد از چند بار پوشیدن فرم پای شما را می‌گیرد.',
      spec('کرباس نخی', 'لاستیک ولکانیزه', 'کرباس', TRUE),
      [('زرشکی', dict(main=Z, second=Z, accent='#d9a24a', sole=W, outsole='#c98d4b')), ('سرمه‌ای', dict(main=N, second=N, accent=A, sole=W, outsole='#c98d4b')), ('مشکی', dict(main=K, second=K, accent=T, sole=W, outsole=K))]),
    p('yalda', 'کفش پاشنه‌بلند یلدا', 'women-heels', 'pump', 3690000, 'پنجهٔ کشیده، پاشنهٔ هفت سانتی',
      'قوس کف پا با یک لایهٔ فوم پر شده تا وزن فقط روی پنجه نیفتد. پاشنهٔ هفت سانتی برای یک مهمانی چندساعته بلند به نظر می‌رسد و هنوز می‌شود با آن راه رفت.',
      spec('چرم براق', 'چرم مصنوعی با پنجهٔ ضدلغزش', 'چرم بز', SNUG, '۷ سانتی‌متر'),
      [('اناری', dict(main=A, sole=DARK_SOLE, lining='#ecd6b8')), ('مشکی', dict(main=K, sole=A, lining='#ecd6b8')), ('شیری', dict(main=C, sole='#8a5a34', lining='#f5ead8', heel='#8a5a34'))], featured=True),
    p('termeh', 'مری‌جین ترمه', 'women-heels', 'maryjane', 3390000, 'بند روی پا، پاشنهٔ پهن چهار سانتی',
      'بند روی پا نمی‌گذارد کفش از پاشنه در برود و پاشنهٔ پهن روی سنگ‌فرش و پلهٔ مترو گیر نمی‌کند.',
      spec('چرم گاوی', 'لاستیک فشرده', 'چرم بز', TRUE, '۴ سانتی‌متر'),
      [('سرمه‌ای', dict(main=N, accent='#d9a24a', sole=DARK_SOLE)), ('یشمی', dict(main=Y, accent='#d9a24a', sole=DARK_SOLE)), ('زرشکی', dict(main=Z, accent='#d9a24a', sole=DARK_SOLE))]),
    p('narvan', 'بالرین نارون', 'women-flats', 'ballet', 1980000, 'تخت و تاشو، با پاپیون دوخته',
      'آن‌قدر نرم است که از وسط تا می‌شود و در کیف جا می‌گیرد. برای راه‌های کوتاه و جاهایی که باید کفش عوض کنید.',
      spec('چرم بره', 'لاستیک نازک انعطاف‌پذیر', 'پارچهٔ نخی', SNUG),
      [('گلبهی', dict(main=G, cap=N, sole='#c98d4b')), ('مشکی', dict(main=K, cap='#4b4341', sole='#8a5a34')), ('آبی یخی', dict(main=I, cap=Z, sole='#c98d4b'))], was=2350000),
    p('sayeh', 'لوفر سایه', 'women-flats', 'loafer', 3150000, 'چرم نرم با سگک فلزی',
      'بدون بند و بدون زیپ. چرم رویه نازک انتخاب شده تا از همان روز اول پشت پا را نزند.',
      spec('چرم گاوی نرم', 'لاستیک سبک', 'چرم بز', TRUE),
      [('مشکی', dict(main=K, second=K, metal='#d9a24a', sole=DARK_SOLE)), ('شیری', dict(main=C, second=C, metal='#b98434', sole='#8a5a34')), ('اناری', dict(main=A, second=A, metal='#e2b665', sole=DARK_SOLE))], featured=True),
    p('azar', 'نیم‌بوت آذر', 'women-boots', 'tallboot', 5480000, 'ساق کوتاه با زیپ کناری و پاشنهٔ پهن',
      'زیپ از داخل ساق باز می‌شود و تسمهٔ دور قوزک تنظیم‌پذیر است. داخلش پرز کوتاه دارد؛ برای زمستان تهران کافی است، برای برف سنگین نه.',
      spec('چرم گاوی', 'لاستیک عاج‌دار', 'پرز مصنوعی', TRUE, '۵ سانتی‌متر'),
      [('قهوه‌ای', dict(main='#4a2a22', accent=H, sole=DARK_SOLE)), ('مشکی', dict(main=K, accent=Z, sole=DARK_SOLE))], featured=True),
    p('mahtab', 'چلسی مهتاب', 'women-boots', 'chelsea', 4850000, 'کش کناری، بدون زیپ و بند',
      'چلسی ساده‌ای که با یک حرکت پوشیده می‌شود. کش دو طرف بعد از چند ماه شل نمی‌شود چون از داخل دو لایه دوخته شده.',
      spec('جیر', 'لاستیک فشرده', 'چرم بز', TRUE),
      [('گندمی', dict(main=D, second=B, sole='#4a3328')), ('زرشکی', dict(main=Z, second=K, sole=DARK_SOLE))]),
    p('limoo', 'صندل لیمو', 'women-sandals', 'sandal', 1890000, 'چرم با بند دور مچ',
      'بند مچ سه سوراخ دارد و کف آن کمی گود است تا پا سُر نخورد.',
      spec('چرم گاوی', 'لاستیک دوخته‌شده', 'چرم', WIDE),
      [('عسلی', dict(main=H, sole='#d8b182')), ('اناری', dict(main=A, sole='#d8b182')), ('مشکی', dict(main=K, sole='#b98a5a'))]),
    p('mahoor', 'گیوه ماهور', 'women-giveh', 'giveh', 2150000, 'رویهٔ نخی بافته، زیرهٔ پارچهٔ فشرده',
      'رویه با نخ پنبه بافته شده و هوا از آن رد می‌شود. زیره از لایه‌های پارچهٔ فشرده است؛ در باران نپوشید و دور از آفتاب خشکش کنید.',
      spec('بافت نخ پنبه', 'پارچهٔ فشرده', 'ندارد', TRUE),
      [('اناری', dict(main='#f2eee2', accent=A, sole='#e3d3b2')), ('سرمه‌ای', dict(main='#f2eee2', accent=N, sole='#e3d3b2'))], featured=True),

    p('alborz', 'کتانی البرز', 'men-sneakers', 'court', 2990000, 'چرم صاف، بدون هیچ نوشته‌ای',
      'همان کتانی ساده‌ای که با همه‌چیز می‌پوشید. زیره دور تا دور دوخته شده و فقط با چسب نگه داشته نشده است.',
      spec('چرم گاوی صاف', 'کائوچوی دوخته‌شده', 'پارچهٔ نخی', TRUE),
      [('سرمه‌ای', dict(main=W, second=W, accent=N, sole=W, outsole='#d9a24a')), ('مشکی', dict(main=K, second=K, accent='#4b4341', sole=W, outsole='#c98d4b')), ('طوسی', dict(main=T, second='#a5abae', accent=W, sole=W, outsole='#c98d4b'))], featured=True),
    p('tondar', 'کفش پیاده‌روی تندر', 'men-sneakers', 'runner', 3890000, 'زیرهٔ ضخیم برای راه رفتن طولانی',
      'پنجه و پاشنه از جیر ساخته شده تا رویهٔ مشبک زود سوراخ نشود. زیره جای پا را در پیاده‌روی طولانی نگه می‌دارد.',
      spec('پارچهٔ مشبک و جیر', 'فوم EVA با لایهٔ لاستیکی', 'پارچهٔ تنفسی', SNUG),
      [('یشمی', dict(main=Y, second='#dfe5dc', accent='#d9a24a', sole='#f5f2ea', outsole=K)), ('سرمه‌ای', dict(main=N, second=T, accent=A, sole='#f5f2ea', outsole=A))], was=4390000),
    p('koocheh', 'کتانی ساق‌دار کوچه', 'men-sneakers', 'hightop', 2390000, 'کرباس محکم با پنجهٔ لاستیکی',
      'برای هر روز. بندش بلند است و می‌شود یک دور دور قوزک پیچید.',
      spec('کرباس نخی', 'لاستیک ولکانیزه', 'کرباس', TRUE),
      [('زیتونی', dict(main=O, second=O, accent='#d9a24a', sole=W, outsole='#c98d4b')), ('مشکی', dict(main=K, second=K, accent=A, sole=W, outsole=K))]),
    p('behzad', 'آکسفورد بهزاد', 'men-formal', 'oxford', 4950000, 'بند بسته، پنجهٔ ساده',
      'برای کت‌وشلوار و جلسهٔ مهم. پنجه ساده است و با یک واکس خوب برق می‌افتد. زیره دوخته شده و می‌شود تخت آن را عوض کرد.',
      spec('چرم گاوی واکس‌خور', 'چرم با پاشنهٔ لاستیکی', 'چرم بز', TRUE, '۲/۵ سانتی‌متر'),
      [('مشکی', dict(main=K, sole=DARK_SOLE, lace='#4b4341')), ('زرشکی', dict(main='#5a1723', sole=DARK_SOLE, lace='#2a0d13'))], featured=True),
    p('kaveh', 'بروگ کاوه', 'men-formal', 'oxford', 5250000, 'پنجهٔ سوراخ‌کاری‌شده، چرم عسلی',
      'سوراخ‌کاری روی پنجه از رسمی بودنش کم می‌کند؛ با شلوار پارچه‌ای و جین تیره هم می‌آید.',
      spec('چرم گاوی واکس‌خور', 'چرم با پاشنهٔ لاستیکی', 'چرم بز', TRUE, '۲/۵ سانتی‌متر'),
      [('عسلی', dict(main='#9a5426', brogue=True, sole=DARK_SOLE, lace='#3a1f14')), ('قهوه‌ای', dict(main=B, brogue=True, sole=DARK_SOLE, lace='#2a1510'))], was=5900000),
    p('sepehr', 'کالج سپهر', 'men-loafers', 'loafer', 3580000, 'کالج کلاسیک با دوخت دستی پنجه',
      'خط دوخت پنجه با دست انجام می‌شود. بدون جوراب یا با جوراب کوتاه بپوشید.',
      spec('چرم گاوی', 'لاستیک سبک', 'چرم بز', WIDE),
      [('قهوه‌ای', dict(main=B, second=B, sole=DARK_SOLE)), ('سرمه‌ای', dict(main=N, second=N, sole='#8a5a34')), ('عسلی', dict(main='#a8622d', second='#8a4a26', sole=DARK_SOLE))]),
    p('rastak', 'کالج سگک‌دار رستاک', 'men-loafers', 'loafer', 3890000, 'جیر با سگک فلزی',
      'جیر نرم با سگک فلزی کوچک. جیر آب را دوست ندارد؛ پیش از اولین پوشیدن اسپری ضدآب بزنید.',
      spec('جیر', 'لاستیک سبک', 'چرم بز', TRUE),
      [('زیتونی', dict(main=O, second=O, metal='#d9a24a', sole='#8a5a34')), ('مشکی', dict(main=K, second=K, metal='#c9ccce', sole=DARK_SOLE))]),
    p('dena', 'بوت دنا', 'men-boots', 'boot', 6350000, 'زیرهٔ عاج‌دار، ساق پددار',
      'برای مسیر خاکی و زمستان کوهپایه. زیرهٔ عاج‌دار روی گل و برف کم‌عمق لیز نمی‌خورد و لبهٔ ساق پد دارد تا قوزک را نزند.',
      spec('نوبوک ضدآب', 'لاستیک عاج‌دار', 'نمد نازک', WIDE),
      [('گندمی', dict(main=D, second=B, sole='#4a3328', lace=Z, accent=W)), ('مشکی', dict(main=K, second='#4b4341', sole=K, lace='#d9a24a', accent='#d9a24a'))], featured=True),
    p('rey', 'چلسی ری', 'men-boots', 'chelsea', 5290000, 'چرم با کش کناری',
      'با شلوار راسته می‌آید و زیر شلوار پارچه‌ای هم پنهان می‌شود. پشت پاشنه زبانه دارد تا راحت پوشیده شود.',
      spec('چرم گاوی', 'لاستیک فشرده', 'چرم بز', TRUE),
      [('قهوه‌ای', dict(main='#4a3226', second=K, sole=DARK_SOLE)), ('مشکی', dict(main=K, second='#4b4341', sole=DARK_SOLE))]),
    p('kavir', 'صندل دوبند کویر', 'men-sandals', 'slide', 2190000, 'کفی چوب‌پنبه با دو سگک',
      'کفی چوب‌پنبه‌ای بعد از یک هفته گودی پای شما را به خود می‌گیرد. هر دو بند جدا تنظیم می‌شود.',
      spec('چرم گاوی', 'EVA', 'جیر روی چوب‌پنبه', WIDE),
      [('زیتونی', dict(main=O, sole='#d2ab7c', outsole=DARK_SOLE)), ('قهوه‌ای', dict(main=B, sole='#d2ab7c', outsole=DARK_SOLE)), ('مشکی', dict(main=K, sole='#d2ab7c', outsole=DARK_SOLE))]),
    p('mahan', 'گیوه ماهان', 'men-giveh', 'giveh', 2390000, 'رویهٔ نخی بافته، زیرهٔ پارچهٔ فشرده',
      'خنک‌ترین کفش تابستان. رویه با نخ پنبه بافته شده و زیره از لایه‌های پارچهٔ فشرده است؛ آب خرابش می‌کند، گرما نه.',
      spec('بافت نخ پنبه', 'پارچهٔ فشرده', 'ندارد', TRUE),
      [('مشکی', dict(main='#f2eee2', accent=K, sole='#e3d3b2')), ('زرشکی', dict(main='#f2eee2', accent=Z, sole='#e3d3b2'))]),
]

if __name__ == '__main__':
    target = Path(__file__).resolve().parents[1] / 'backend/products/demo_catalog.json'
    target.write_text(json.dumps({'colors': COLORS, 'categories': CATEGORIES, 'products': PRODUCTS}, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(len(PRODUCTS), 'products ->', target.name)
