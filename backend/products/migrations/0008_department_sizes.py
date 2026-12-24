from django.db import migrations


def fill(apps, schema_editor):
    """Give each department the sizes its shoes already come in, and leave room for half sizes between."""
    Size, Category, Variant = (apps.get_model('products', name) for name in ('Size', 'Category', 'ProductVariant'))
    for size in Size.objects.all():
        try:
            number = float(size.name)
        except ValueError:
            continue
        if size.order in (0, int(number)):
            size.order = round(number * 10)
            size.save(update_fields=['order'])
    parents = dict(Category.objects.values_list('pk', 'parent_id'))
    used = {}
    for category, size in Variant.objects.filter(size__isnull=False).values_list('product__category_id', 'size_id').distinct():
        seen = set()
        while parents.get(category) and category not in seen:
            seen.add(category)
            category = parents[category]
        used.setdefault(category, set()).add(size)
    for department in Category.objects.filter(parent=None):
        department.sizes.set(used.get(department.pk, ()))


class Migration(migrations.Migration):
    dependencies = [('products', '0007_panel_managed_shop')]
    operations = [migrations.RunPython(fill, migrations.RunPython.noop)]
