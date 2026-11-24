WITH portrait(src) AS (
 VALUES
 ('/media/6d8310bf-2d81-490d-b374-b95ce0117d28.jpg'),
 ('/media/6f543ee6-1dce-46cd-a5dd-395906684efe.jpg'),
 ('/media/90fae0b0-a92a-4f63-ad10-4bfc2bdcfdea.jpg'),
 ('/media/124dc6b1-d7bd-4640-be5a-30225c08ed9c.jpg'),
 ('/media/4a4b0b9c-d8bc-4900-bf85-5e5e6c731199.jpg'),
 ('/media/2835f7ad-3dbb-481a-ba91-61bf3f40c528.jpg')
),
documents(kind, content) AS (
 SELECT 'draft', draft FROM cms_state WHERE id=1
 UNION ALL
 SELECT 'published', published FROM cms_state WHERE id=1
),
updated AS (
 SELECT kind, json_set(content, '$.gallery', json((
  SELECT json_group_array(json(CASE
   WHEN json_extract(photo.value, '$.album')='tastings'
    AND json_extract(photo.value, '$.src') IN (SELECT src FROM portrait)
   THEN json_set(photo.value, '$.album', 'collection')
   ELSE photo.value
  END) ORDER BY CAST(photo.key AS INTEGER))
  FROM json_each(content, '$.gallery') AS photo
 ))) AS content
 FROM documents
 WHERE EXISTS (
  SELECT 1 FROM json_each(content, '$.gallery') AS photo
  WHERE json_extract(photo.value, '$.album')='tastings'
   AND json_extract(photo.value, '$.src') IN (SELECT src FROM portrait)
 )
)
UPDATE cms_state
SET draft=coalesce((SELECT content FROM updated WHERE kind='draft'), draft),
    published=coalesce((SELECT content FROM updated WHERE kind='published'), published),
    revision=revision+1,
    updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),
    updated_by='Codex'
WHERE id=1 AND EXISTS(SELECT 1 FROM updated);

INSERT INTO cms_versions(id,content,created_at,created_by,note)
SELECT '20261124-portrait-tasting-photos',published,updated_at,updated_by,
       'Вертикальные фотографии перенесены из дегустаций в коллекцию'
FROM cms_state WHERE id=1 AND changes()>0
ON CONFLICT(id) DO NOTHING;
