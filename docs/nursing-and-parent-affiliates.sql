-- Preserve anonymous direct-link history. Attribute only future tagged visits to Amazon.
insert into hq.book_routes(tag,placement,site,label,skus) values
 ('arqrnrhythm-20','rn-rhythm','scrubsandshears.com','Nursing rhythm guide',array['B0HRSBPYJ6']),
 ('arqahbible-20','family-bible','authorhub-amber.vercel.app','Bible coloring sample',array['B0HX67KLY7']);
